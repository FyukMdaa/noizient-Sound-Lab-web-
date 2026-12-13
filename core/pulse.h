#pragma once
#include "pads.h"

namespace noizient {
// One continuous transport. Step zero is the downbeat. All musical decisions
// use the step number and seed, independent of callback size and noise draws.
class Pulse {
    Pads pads;
    enum Param { Tempo,Density,Sync,Swing,Ghost,Weight,Soft,Variation,Repeat,
                 Resonance,Width,Bright,Motion,Count };
    std::array<double,Count> target{110,.72,0,0,.1,.6,.7,.3,.5,.5,.6,.4,0},v{};
    std::array<double,3> gain{};
    struct Tone {
        double phase=0,detune=0,step=0,level=0,drift=0;
        double x=0,y=0,c=0,s=0;
    };
    std::array<Tone,6> field{};
    struct Hit {double age=10,level=0,phase=0;};
    std::array<Hit,4> kicks{};
    int nextHit=0;
    double tickAge=10,tickLevel=0,pan=0,rimAge=10,rim=0;
    double sub=0,duck=0,air=0,body=0,sideLo=0,sideLo2=0;
    double dt,glide,lower,cut=0,roll=0,sidePole,release;
    double density=0,sync=0,spread=0,half=0,shade=0;
    double position=0,next=0;
    uint64_t step=0;
    uint32_t seed;
    Random noise;
    static double advance(double& phase,double inc){
        phase+=inc;
        if(phase>=tau) phase-=tau;
        return phase;
    }
    void refresh(uint64_t frame,const std::array<double,3>& mix) {
        for(int i=0;i<Count;++i) v[i]=frame?lerp(v[i],target[i],glide):target[i];
        for(int i=0;i<3;++i) gain[i]=frame?lerp(gain[i],mix[i]*.01,glide):mix[i]*.01;
        pads.refresh(frame==0,glide);
        const double bars=position/16;
        // Independent cycles keep the same tempo under a changing arrangement.
        const double motion=v[Motion], rise=.5-.5*std::cos(tau*bars/32);
        half=motion*smooth((rise-.35)/.55);
        sync=lerp(v[Sync],.12+.8*rise,motion);
        density=v[Density]*(1-.61*motion*bell(std::fmod(bars/16.,1.)));
        spread=v[Width]*(1-.77*motion*bell(std::fmod(bars/24.,1.)));
        shade=v[Bright]*(1-.72*motion*rise);
        cut=lp(880+shade*3000,1/dt);
        for(int i=0;i<6;++i){
            auto& f=field[i];
            const double breath=.5+.5*std::sin(tau*bars/(8+4*i)+f.drift);
            const double chord=.5+.5*std::cos(tau*(bars/32+i*.37));
            f.level=(.22+.38*breath+.40*chord)*(i==0?1.:.79)*(1-.26*motion*rise);
        }
    }
    void strike(){
        const int slot=step%16;
        const uint32_t bar=uint32_t(step/16);
        const uint32_t span=v[Repeat]<.33?8:v[Repeat]<.67?16:32;
        // Stable two-bar pattern; the variation seed changes every 8/16/32 bars.
        Random decisions{seed ^ (bar/span*0x9e3779b9u) ^ (uint32_t(step%32)*0x85ebca6bu)};
        const bool shifted=decisions.next()<sync;
        const bool fill=decisions.next()<v[Variation];
        double kick=0;
        if(slot==0) kick=1;
        if(slot==8) kick=(bar%2 || !shifted)?.92:0;
        if(slot==4 || slot==12) kick=.86*(1-sync)*(1-half);
        if(slot==6 || slot==14) kick=.85*sync*(1-half);
        if(slot==10 && !(bar%2) && shifted) kick=.9;
        if(slot==3 || (slot==13 && fill)) kick=.54*sync;
        if(slot==15 || slot==7 || slot==2) kick=.38*v[Ghost]*(fill?1:.38);
        if(slot!=0 && slot!=8) kick*=std::min(1.,density*1.55);
        if(kick>.001){
            kicks[nextHit]={0,kick,0};
            nextHit=(nextHit+1)%kicks.size();
        }
        if(slot==4 || slot==12 || (slot==15 && fill)){
            rimAge=0;
            rim=(slot==15?.28:1)*density;
        }
        const double chance=slot%2?density*.58:std::min(1.,density*1.7);
        if(decisions.next()<chance || (slot%4==2 && density>0)){
            tickAge=0;
            tickLevel=(slot%4==2?1.:slot%2?.35:.58)*std::sqrt(density);
            pan=.42*decisions.white();
        }
        pads.trigger(seed,bar,slot,int(1./dt+.5),half);
        ++step;
        next=double(step)+(step%2?.32*v[Swing]:0.);
    }
public:
    Pulse(int rate,uint32_t initial):dt(1./rate),glide(lp(.78,rate/128.)),lower(lp(480,rate)),
        sidePole(lp(165,rate)),release(std::exp(-dt/.13)),seed(initial),noise{initial^0x672a78ddu}{
        Random phase{seed^0xe12cb44du};
        constexpr double hz[]={196.,220.,261.626,293.665,329.628,392.};
        for(int i=0;i<6;i++){
            auto& f=field[i];
            f.phase=tau*phase.next(); f.detune=tau*phase.next(); f.drift=tau*phase.next();
            f.step=tau*hz[i]*dt;
            const double damping=std::exp(-dt/(.37+.08*i));
            f.c=std::cos(f.step)*damping; f.s=std::sin(f.step)*damping;
        }
    }
    void set(int index,double value){
        if(index>=Count) pads.set(index-Count,value);
        if(index>=0 && index<Count && std::isfinite(value))
            target[index]=index==Tempo?std::clamp(value,70.,130.):unit(value*.01);
    }
    int currentPad() const {return pads.current();}
    uint32_t currentStep() const {return uint32_t(step?step-1:0);}
    Stereo sample(uint64_t frame,const std::array<double,3>& mix){
        if((frame&127)==0) refresh(frame,mix);
        if(position+1e-8>=next) strike();
        position+=dt*v[Tempo]/15.;
        const double white=noise.white();
        air=lerp(air,white,cut); roll=lerp(roll,air,cut);body=lerp(body,white,lower);
        const double band=roll-body;
        double low=0,excite=0;
        duck*=release;
        for(auto& h:kicks){
            if(h.age>=.65) continue;
            const double a=h.age,attack=1-std::exp(-a/(.0016+.005*v[Soft]));
            const double env=h.level*attack*attack*std::exp(-a/(.083+.064*v[Weight]))*smooth((.65-a)/.08);
            const double hz=55+90*std::exp(-a/.021);
            low+=env*std::sin(advance(h.phase,tau*dt*hz));
            excite+=env;
            duck=std::max(duck,env);
            h.age+=dt;
        }
        const double bass=std::sin(advance(sub,tau*dt*65.406));
        const double mono=gain[0]*(low*(.19+.18*v[Weight])+bass*.066*v[Weight]*(1-.62*duck));
        const double hit=rim*smooth(rimAge/(.005+.009*v[Soft]))*std::exp(-rimAge/.061);
        const double tick=tickLevel*smooth(tickAge/(.002+.006*v[Soft]))*std::exp(-tickAge/.038);
        const double drum=hit*(.11*std::sin(tau*196*rimAge+.8*std::sin(71*rimAge))+.12*body);
        const double metal=tick*band*(.086+.18*shade)*(1-.48*v[Soft]);
        rimAge+=dt; tickAge+=dt;
        double center=mono+gain[1]*(drum+metal);
        double side=gain[1]*pan*metal;
        // Damped complex resonators excited by the same attacks as the rhythm.
        const double source=(gain[0]*excite*.25+gain[1]*(hit+.4*tick))*band;
        for(int i=0;i<6;++i){
            auto& f=field[i];
            const double x=f.c*f.x-f.s*f.y+source;
            f.y=f.s*f.x+f.c*f.y; f.x=x;
            const double a=std::sin(advance(f.phase,f.step));
            const double b=std::sin(advance(f.detune,f.step*(1+(i%2?.0014:-.0011))));
            const double ring=f.x/(22+std::abs(f.x));
            const double level=f.level*gain[2]*(1-.22*duck);
            center+=level*(.026*(a+b)+.051*v[Resonance]*ring);
            side+=level*(.035*(a-b)+.068*v[Resonance]*ring)*(i%2?1:-1);
        }
        pads.add(center,side,std::max({gain[0],gain[1],gain[2]}));
        return {center+side,center-side};
    }
    // High-pass only the side signal, after diffusion. Preserve the mono sum.
    void spatial(Stereo& out){
        const double mid=.5*(out.l+out.r), side=.5*(out.l-out.r);
        sideLo=lerp(sideLo,side,sidePole);
        const double hp=side-sideLo;
        sideLo2=lerp(sideLo2,hp,sidePole);
        const double diff=spread*1.65*(hp-sideLo2);
        out={mid+diff,mid-diff};
    }
};
}
