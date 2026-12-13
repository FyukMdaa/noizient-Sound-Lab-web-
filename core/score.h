#pragma once
#include "dsp.h"

namespace noizient {
// Four eight-step phrases: statement, return, variation, resolution.
// The silent steps separate phrases without interrupting the sustained chord.
struct Score {
    Random random;
    int motif[4]{}, variation=0, slot=-1, degree=0, chord=0;
    double length, hz, noteHz=0, distance=0;
    bool rest=true;
    Score(bool sleep,uint32_t seed)
        : random{seed^0x42a183bdu}, length(sleep?5.75:3.75), hz(sleep?98.:103.41) {}
    static double ratio(int degree){
        constexpr double scale[]={1.,1.125,1.25,1.5,5./3.,2.,2.25,2.5};
        return scale[degree];
    }
    void select(int next){
        slot=next;
        const int pos=slot%8, phrase=(slot/8)%4;
        if(slot%32==0){
            motif[0]=int(random.next()*3);
            for(int i=1;i<4;++i)
                motif[i]=std::clamp(motif[i-1]+(random.next()<.5?-1:1),0,4);
            variation=random.next()<.5?1:-1;
        }
        const int progression[]={0,2,3,0};
        chord=progression[phrase];
        rest=pos>=4 && !(phrase==2 && pos==5);
        degree=motif[pos%4];
        if(phrase==2 && pos%2) degree=std::clamp(degree+variation,0,4);
        if(phrase==3) degree=pos==3?0:motif[3-pos%4];
        noteHz=2*hz*ratio(degree);
        distance=std::min(std::abs(noteHz-hz*ratio(chord)),std::abs(noteHz-hz*ratio(chord+2)));
    }
    void blend(double t,double amount,double guard,double brightness,double& pad,double& note){
        const double x=t/length;
        const int index=int(x);
        if(slot!=index) select(index);
        if(!amount) return;
        const double age=t-index*length;
        const double local=x-(index/8)*8;
        const double swell=smooth(local)*smooth(8-local);
        const double low=tau*hz*(local*length);
        const double chordTone=.50*std::sin(low*ratio(chord))+.34*std::sin(low*ratio(chord+2));
        pad=lerp(pad,.68*pad+swell*chordTone,amount);
        double line=0;
        if(!rest){
            const double p=tau*noteHz*age;
            // Reduce close pairs more strongly than unisons or widely separated tones.
            const double near=distance<1 ? 0 : unit(1-distance/60);
            line=bell(unit(age/(.91*length)))*(std::sin(p)+.2*brightness*std::sin(2*p))
                *(1-.38*guard*near);
        }
        note=lerp(note,line,amount);
    }
};

// Energy of the incoming low-mid band controls how much new pitch is added.
// Stereo-linked RMS attenuation never raises the output.
class Balance {
    Stereo slow{},fast{};
    double energy=0,power=0,gain=1,lo,hi,follow,attack,release;
public:
    explicit Balance(int rate):lo(lp(75,rate)),hi(lp(480,rate)),follow(lp(.7,rate)),
        attack(lp(3,rate)),release(lp(.15,rate)) {}
    double space(const Stereo& s,double amount){
        fast.l=lerp(fast.l,s.l,hi); fast.r=lerp(fast.r,s.r,hi);
        slow.l=lerp(slow.l,s.l,lo); slow.r=lerp(slow.r,s.r,lo);
        const double l=fast.l-slow.l, r=fast.r-slow.r;
        energy=lerp(energy,.5*(l*l+r*r),follow);
        return 1-.52*amount*energy/(energy+.0036);
    }
    void level(Stereo& s,double amount){
        power=lerp(power,.5*(s.l*s.l+s.r*s.r),follow);
        const double target=power>.0081 ? std::sqrt(.0081/power) : 1.;
        gain=lerp(gain,target,target<gain?attack:release);
        const double g=lerp(1.,gain,amount);
        s.l*=g; s.r*=g;
    }
};
}
