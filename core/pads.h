#pragma once
#include "dsp.h"

namespace noizient {
// One voice, also used by the isolated pad audition. Time constants in seconds.
class PadVoice {
    struct Colour {
        double octave, attack, decay, ratio, upper, bend, dust, level;
    };
    inline static constexpr Colour bank[]={
        {1,.003,.066,3.81,.48,.075,.19,.24}, // hollow wood
        {2,.005,.112,2.76,.33,.008,.06,.16}, // porcelain
        {1,.018,.31,2.01,.25,0,.09,.16},     // felt
        {1,.004,.19,3,.56,.013,.32,.18},      // muted string
        {2,.014,.29,2.41,.23,0,.01,.13},      // glass
        {2,.008,.085,1.5,.16,-.42,.03,.19},   // droplet
        {1,.026,.074,2,.09,0,3.2,.21},        // brush
        {1,.26,.082,2.005,.72,0,.38,.22}      // reverse bloom
    };
    int id=0;
    double t=2,dt=0,phase=0,inc=0,velocity=0,air=0,body=0,hi=0,lo=0;
    Random rng{};
public:
    double pan=0;
    void start(int key,int rate,double hz,double strength,double offset,uint32_t seed){
        id=key; t=phase=air=body=0; dt=1./rate;
        pan=offset; velocity=strength; rng.state=seed;
        inc=tau*dt*hz*bank[id].octave;
        hi=lp(id==6?2400:1600,rate); lo=lp(id==6?690:310,rate);
    }
    double sample(){
        const auto& c=bank[id];
        const double a=t, tail=a-c.attack, end=c.attack+5*c.decay;
        if(a>=end) return 0;
        t+=dt;
        const double env=smooth(a/c.attack)*std::exp(-std::max(0.,tail)/c.decay)*smooth((end-a)/.032);
        phase+=inc*(1+c.bend*std::exp(-a/(id==5?.041:.012)));
        air=lerp(air,rng.white(),hi); body=lerp(body,air,lo);
        const double transient=std::exp(-std::max(0.,tail)/(.43*c.decay));
        double tone=std::sin(phase)+velocity*c.upper*transient*std::sin(c.ratio*phase);
        if(id==2 || id==4) tone=.73*tone+.27*std::sin(phase*1.004);
        if(id==3) tone+=.35*transient*std::sin(2*phase);
        if(id==6) tone*=.06;
        const double dust=c.dust*(air-body)*(id==6?1:transient);
        return c.level*velocity*env*(tone+dust);
    }
};

class Pads {
    // 52..62: auto, level, density, then eight selection switches.
    std::array<double,11> controls{};
    std::array<PadVoice,10> voices{};
    int cursor=0;
    int last=-1;
    double level=0;
public:
    void set(int i,double value){
        if(i>=0 && i<int(controls.size()) && std::isfinite(value)) controls[i]=unit(value*.01);
    }
    void refresh(bool first,double glide){
        const double target=controls[0]*controls[1];
        level=first?target:lerp(level,target,glide);
    }
    int current() const {return last;}
    void trigger(uint32_t seed,uint32_t bar,int slot,int rate,double motion){
        last=-1;
        if(!controls[0] || !controls[2]) return;
        // A two-bar question and answer, recalled with a different ending.
        // The last bar of each eight leaves room for the rhythm.
        if(bar%8==7) return;
        constexpr int patterns[][4]={{2,7,10,15},{3,6,11,14},{2,5,9,14},{1,7,10,13}};
        Random motif{seed ^ 0x7a69b43du ^ ((bar/8)*0x9e3779b9u)};
        const int shape=int(motif.next()*4);
        const int root=int(motif.next()*3);
        const int row=(shape+(bar%2)+(bar%8==5))%4;
        int note=0;
        while(note<4 && patterns[row][note]!=slot) ++note;
        if(note==4) return;
        Random event{seed ^ (bar*0x85ebca6bu) ^ (slot*0x27d4eb2du)};
        constexpr double chance[]={1.55,.69,1.22,.49};
        if(event.next()>=controls[2]*chance[note]*(1-.35*motion)) return;
        int keys[8],count=0;
        for(int i=0;i<8;i++) if(controls[3+i]) keys[count++]=i;
        if(!count) return;
        const int first=int(motif.next()*count);
        const int key=keys[(first+(bar%2)+(note%2?1:0)+(bar%8/2))%count];
        last=key;
        constexpr double hz[]={196.,220.,261.626,293.665,329.628,392.};
        constexpr int pitch[][4]={{0,2,1,3},{2,1,0,1}};
        const int degree=root+pitch[bar%2][note];
        const double velocity=(note%2?.57:.91)+.08*event.white();
        const double offset=.28*event.white();
        voices[cursor].start(key,rate,hz[degree],velocity,offset,event.state);
        cursor=(cursor+1)%voices.size();
    }
    void add(double& center,double& side,double mix){

        for(auto& v:voices){
            const double value=v.sample()*level*mix;
            center+=value;side+=value*v.pan;
        }
    }
};
}
