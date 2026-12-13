#pragma once
#include "dsp.h"

namespace noizient {
// Each texture has its own random stream. Changing one gain cannot shift another.
class Textures {
    struct Channel {
        Random rain{}, wind{}, pink{}, brown{};
        std::array<double,9> octaves{};
        double veil=0, mist=0, floor=0, patter=0;
        double wet=0, hiss=0, drop=0, breeze=0, low=0, deep=0;
    };
    Channel channels[2];
    std::array<double,9> poles{}, weights{};
    std::array<double,4> gain{};
    double wetPole, hissPole, breezePole, lowPole, deepPole, decay, smoothing, chance;
    double high,base,attack,soft=.9,targetSoft=.9;
    double gust, phase, step;
public:
    Textures(int rate, uint32_t seed)
        : wetPole(lp(6800,rate)), hissPole(lp(950,rate)), breezePole(lp(650,rate)),
          lowPole(lp(85,rate)), deepPole(lp(32,rate)), decay(std::exp(-1./(.014*rate))),
          smoothing(lp(0.8,rate)), chance(37./rate),
          high(lp(2700,rate)),base(lp(330,rate)),attack(lp(11,rate)),gust(0), phase(0), step(tau/(rate*13.)) {
        Random seeds{seed^0x73be2415u};
        for(auto& c:channels) {
            for(auto rng:{&c.rain,&c.wind,&c.pink,&c.brown}) {
                seeds.next();
                rng->state=seeds.state ^ (seeds.state>>16);
            }
        }
        phase=tau*seeds.next();
        // Equal RMS for octave-spaced low-pass filters approximates a pink spectrum.
        for(int i=0;i<9;++i) {
            poles[i]=lp(31.25*(1<<i),rate);
            weights[i]=std::sqrt(3*(2-poles[i])/poles[i]);
        }
    }
    void setSoftness(double value){targetSoft=.01*value;}
    void add(Stereo& out,const double* target,uint64_t frame) {
        soft=frame?lerp(soft,targetSoft,smoothing):targetSoft;
        bool active=false;
        for(int i=0;i<4;++i) {
            gain[i]=lerp(gain[i],target[i]*.01,smoothing);
            if(target[i]==0 && gain[i]<1e-7) gain[i]=0;
            active |= gain[i]>0;
        }
        if(!active) return;
        if((frame&127)==0) {
            phase+=128*step;
            gust=.68+.21*std::sin(phase)+.11*std::sin(phase*2.37);
        }
        for(int ch=0;ch<2;++ch) {
            Channel& c=channels[ch];
            const double n=c.rain.white();
            c.wet=lerp(c.wet,n,wetPole);
            c.hiss=lerp(c.hiss,n,hissPole);
            c.drop*=decay;
            const double event=c.rain.next();
            if(event<chance) c.drop=std::min(1.,c.drop+event/chance);
            // Same drops and noise source as the original rain. Round the attack,
            // move energy down and roll off the top with two cascaded poles.
            c.patter=lerp(c.patter,c.drop,attack);
            c.veil=lerp(c.veil,n,high);
            c.mist=lerp(c.mist,c.veil,high);
            c.floor=lerp(c.floor,c.mist,base);
            const double oldRain=(c.wet-c.hiss)*(.085+.12*c.drop);
            const double softRain=(c.mist-c.floor)*(.105+.038*c.patter);
            c.breeze=lerp(c.breeze,c.wind.white(),breezePole);
            c.low=lerp(c.low,c.breeze,lowPole);
            const double white=c.pink.white();
            double pink=0;
            for(int i=0;i<9;++i) {
                c.octaves[i]=lerp(c.octaves[i],white,poles[i]);
                pink+=weights[i]*c.octaves[i];
            }
            c.deep=lerp(c.deep,c.brown.white(),deepPole);
            (ch ? out.r : out.l)+=gain[0]*lerp(oldRain,softRain,soft)
                +gain[1]*(c.breeze-c.low)*gust*.35+gain[2]*pink*.004
                +gain[3]*c.deep*1.2;
        }
    }
};
}
