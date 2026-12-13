#pragma once
#include "dsp.h"
#include "score.h"
#include "keys.h"

namespace noizient {
// Controls 20..29 and 34..37 are user settings. 30..33 capture the session context.
class Scene {
    enum Param { Drone, Notes, Overtones, Breath, Drift, AM, Speed, Room, Motion, Adapt,
                 Clock, Pref0, Pref1, Pref2, Arrange, Guard, Piano, Pad, Count };
    using Controls=std::array<double,Count>;
    Controls target{}, v{};
    Score score;
    Keys instruments;
    Balance balance;
    int rate;
    bool sleep;
    Random melody, wander;
    double step, glide, damp, root, phase=0, fifth=0, tone=0, amPhase=0;
    double start=0, duration=0, next=0, noteStep=0, azimuth=0;
    int degree=0;
    // Smooth, equal-weight fluctuations per octave of modulation frequency.
    struct DriftBand { double from=0,to=0,position=1; };
    std::array<DriftBand,6> bands{};
    double drift=0, driftTarget=0;
    struct Delay {
        std::vector<double> data;
        size_t head=0;
        double low=0;
        double read(double pole) {
            low=lerp(low,data[head],pole);
            return low;
        }
        void write(double sample) {
            data[head]=sample;
            if(++head==data.size()) head=0;
        }
    };
    std::array<Delay,4> delay;
    bool roomStarted=false;
    void room(Stereo& s) {
        if(!roomStarted && !v[Room]) return;
        roomStarted=true;
        // Orthogonal feedback mixing with high-frequency damping.
        const double a=delay[0].read(damp), b=delay[1].read(damp);
        const double c=delay[2].read(damp), d=delay[3].read(damp);
        const double mean=.5*(a+b+c+d);
        delay[0].write(s.l+.76*(a-mean));
        delay[1].write(s.r+.76*(b-mean));
        delay[2].write(-s.r+.76*(c-mean));
        delay[3].write(-s.l+.76*(d-mean));
        s.l=lerp(s.l,.34*(a-c),v[Room]*.35);
        s.r=lerp(s.r,.34*(b-d),v[Room]*.35);
    }
    void updateDrift(){
        driftTarget=0;
        double increment=128./(rate*1.7);
        for(auto& band:bands){
            if(band.position>=1){
                band.position-=1;
                band.from=band.to;
                band.to=wander.white();
            }
            driftTarget+=lerp(band.from,band.to,smooth(band.position))/bands.size();
            band.position+=increment;
            increment*=.5;
        }
    }
    void schedule(double t) {
        constexpr double scale[]={1.,9./8,5./4,3./2,5./3};
        degree=std::clamp(degree+int(melody.next()*3)-1,0,4);
        noteStep=step*2*scale[degree];
        start=t;
        duration=(sleep?5.:3.)+melody.next()*3;
        next=t+duration+1+melody.next()*(sleep?8:4);
        azimuth=melody.white();
        tone=0;
    }
    static double advance(double& p,double delta) {
        p+=delta;
        if(p>=tau) p-=tau;
        return p;
    }
public:
    std::array<double,3> mix{};
    Scene(int fs,bool night,uint32_t seed)
        : score(night,seed),instruments(fs,night,seed),balance(fs),rate(fs),sleep(night),melody{seed^0xa2bb071du},wander{seed^0xc82582adu},
          step(tau*(night?98.:103.41)/fs),glide(lp(.65,fs)),damp(lp(3500,fs)),root(0) {
        const double ms[]={29.7,37.1,41.1,53.3};
        for(int i=0;i<4;++i) delay[i].data.resize(size_t(rate*ms[i]*.001));
        for(int i=Pref0;i<=Pref2;++i) target[i]=v[i]=.5;
        degree=int(5*melody.next());
        root=tau*melody.next();
    }
    void set(int index,double value) {
        if(index>=0 && index<Count) target[index]=index==Speed ? unit((value-1)/19) : value*.01;
    }
    void control(uint64_t frame,const std::array<double,3>& base) {
        const double elapsed=double(frame)/rate;
        const double alpha=-std::expm1(-128./(rate*4.));
        for(int i=Adapt;i<Arrange;++i) {
            double delta=target[i]-v[i];
            if(i==Clock) delta-=std::round(delta);
            v[i]=frame ? v[i]+alpha*delta : target[i];
        }
        for(int i=Arrange;i<Count;++i){
            v[i]=frame ? lerp(v[i],target[i],alpha*4) : target[i];
            if(!target[i] && v[i]<1e-6) v[i]=0;
        }
        if(!target[Adapt] && v[Adapt]<1e-6) v[Adapt]=0;
        if(!v[Adapt]) {mix=base;return;}
        const double day=.5-.5*std::cos(tau*(v[Clock]+elapsed/86400));
        const double progress=smooth(elapsed/(sleep?600.:180.));
        const double drive=sleep ? -.12*(1-day)-.18*progress : .12*(day-.5)+.08*progress;
        const double weights[]={-.25,.65,1};
        for(int i=0;i<3;++i){
            const double bias=weights[i]*drive+.24*(v[Pref0+i]-.5);
            mix[i]=std::min(100.,base[i]*(1+v[Adapt]*bias));
        }
    }
    void process(Stereo& s,uint64_t frame) {
        for(int i=0;i<Adapt;++i) {
            v[i]=lerp(v[i],target[i],glide);
            if(!target[i] && v[i]<1e-7) v[i]=0;
        }
        const double t=double(frame)/rate;
        if(t>=next) schedule(t);
        if((frame&127)==0) updateDrift();
        drift=lerp(drift,driftTarget,glide);
        const double p=advance(phase,step);
        const double q=advance(fifth,step*1.5);
        const double n=advance(tone,noteStep);
        advance(amPhase,tau*(1+19*v[Speed])/rate);
        const double space=balance.space(s,v[Guard]);
        if(v[Drone] || v[Notes] || score.slot!=int(t/score.length)) {
            double chord=std::sin(p+root)+.38*std::sin(q)
                +v[Overtones]*(.24*std::sin(2*p+2*root)+.1*std::sin(3*p+3*root));
            double melodyLine=bell(unit((t-start)/duration))
                *(std::sin(n)+.2*v[Overtones]*std::sin(2*n));
            score.blend(t,v[Arrange],v[Guard],v[Overtones],chord,melodyLine);
            const double bed=v[Drone]*.065*chord*space;
            const double note=v[Notes]*.063*melodyLine*space;
            const double pan=v[Motion]*(.42*azimuth+.2*std::sin(tau*t/37));
            s.l+=bed+note*std::sqrt(1-pan);
            s.r+=bed+note*std::sqrt(1+pan);
        }
        instruments.add(s,t,v[Piano],v[Pad],space);
        if(v[Breath] || v[Drift] || v[AM]) {
            const double gain=(1-.14*v[Breath]*(1-std::cos(tau*t/(sleep?8.:6.))))
                *(1+.16*v[Drift]*drift)*(1-.06*v[AM]*(1-std::cos(amPhase)));
            s.l*=gain; s.r*=gain;
        }
        room(s);
        balance.level(s,v[Guard]);
    }
};
}
