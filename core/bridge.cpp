#include "overlay.h"
#include "textures.h"
#include "scene.h"
#include "pulse.h"
#include <memory>
#include <vector>

using namespace noizient;

namespace {
struct Engine {
    Profile profile;
    std::unique_ptr<Pulse> pulse;
    std::array<double,3> mix;
    Layers layers;
    Textures textures;
    Scene scene;
    std::array<double,4> extra{};
    int pattern;
    void set(int index, double value) {
        if(index>=39 && pulse){pulse->set(index-39,value);return;}
        if (!std::isfinite(value) || index<0 || index>38) return;
        value=std::clamp(value,0.,100.);
        if(index<3) mix[index]=value;
        else if(index<15) layers[index-3]=index==4 ? std::max(6.,value) : value;
        else if(index<19) extra[index-15]=value;
        else if(index==38) textures.setSoftness(value);
        else if(index>=20) scene.set(index-20,value);
        else pattern=std::min(2,int(value));
    }
    std::unique_ptr<FocusRenderer> focus;
    std::unique_ptr<SleepRenderer> sleep;
    std::unique_ptr<AmbientOverlay> overlay;
    uint64_t frames = 0;
    int rate;
    Engine(int mode, const uint8_t* data, size_t size, int sampleRate, uint32_t seed, int duration, const double* initial)
        : profile(mode==1, mode==2 ? std::vector<uint8_t>{} : std::vector<uint8_t>(data,data+size)),
          mix(mode==1 ? std::array<double,3>{58,44,57} : std::array<double,3>{68,43,39}),
          layers(mode==1 ? Layers{0,21,65,80,15,0,0,9,15,28,28,80}
                         : Layers{45,21,0,78,32,19,9,22,38,58,42,80}),
          textures(sampleRate,seed), scene(sampleRate,mode==1,seed), pattern(mode==1 ? 0 : 2), rate(sampleRate) {
        if(initial) for(int i=0;i<20;++i) set(i,initial[i]);
        if (mode==2) pulse=std::make_unique<Pulse>(rate,seed);
        else if (profile.levels.empty()) return;
        else if (mode==1) {
            auto coefficients=calibrate(profile,std::min(rate,24000));
            sleep=std::make_unique<SleepRenderer>(profile,rate,seed,mix,duration,coefficients);
        } else {
            focus=std::make_unique<FocusRenderer>(profile,rate,seed,mix);
        }
        overlay=std::make_unique<AmbientOverlay>(rate,seed,layers);
    }
};
}
extern "C" {
Engine* lab_create(int mode,const uint8_t* bytes,int size,int rate,uint32_t seed,int duration,const double* initial=nullptr) {
    if (mode<0 || mode>2 || (mode!=2 && (!bytes || size<=0)) || rate<8000 || rate>192000 || duration<120) return nullptr;
    auto engine=std::make_unique<Engine>(mode,bytes,size,rate,seed,duration,initial);
    return engine->overlay ? engine.release() : nullptr;
}
void lab_pad(int key,int rate,float* output,int count){
    if(key<0 || key>=8 || rate<8000 || rate>192000 || !output || count<0) return;
    PadVoice voice;
    voice.start(key,rate,261.626,.95,0,42);
    for(int i=0;i<count;i++) output[i]=voice.sample()*.72;
}
int lab_lastpad(Engine* engine){return engine && engine->pulse ? engine->pulse->currentPad() : -1;}
uint32_t lab_step(Engine* engine) {
    return engine && engine->pulse ? engine->pulse->currentStep() : 0;
}
void lab_destroy(Engine* engine) { delete engine; }
void lab_mix(Engine* engine,int index,double value) {
    if(engine) engine->set(index,value);
}
void lab_render(Engine* engine,float* output,int count) {
    if (!engine || !output || count<0) return;
    for (int i=0;i<count;++i) {
        if((engine->frames&127)==0) engine->scene.control(engine->frames,engine->mix);
        auto sample=engine->pulse ? engine->pulse->sample(engine->frames,engine->scene.mix) :
            engine->focus ? engine->focus->sample(engine->scene.mix) : engine->sleep->sample(engine->scene.mix);
        engine->overlay->add(sample,engine->layers,engine->pattern,false,[](Event){});
        engine->textures.add(sample,engine->extra.data(),engine->frames);
        engine->scene.process(sample,engine->frames);
        if(engine->pulse) engine->pulse->spatial(sample);
        const double ramp=1-std::exp(-double(engine->frames++)/(engine->rate*.45));
        for(int ch=0;ch<2;++ch) {
            double value=(ch ? sample.r : sample.l)*.72*ramp;
            if (!std::isfinite(value)) value=0;
            double absolute=std::abs(value);
            output[i*2+ch]=absolute<=.85 ? value : std::copysign(.85+.14*std::tanh((absolute-.85)/.14),value);
        }
    }
}
}
