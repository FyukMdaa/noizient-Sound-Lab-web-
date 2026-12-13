#pragma once
#include "dsp.h"

namespace noizient {
// Eight bars, two bars per chord. Each chord shares tones with the next.
// Pitches are semitones above the existing low drone, including its tuning.
class Keys {
    struct Voice {
        double phase=0, step=0, env=0, strike=0, left=0, right=0;
    };
    struct Pad {
        double phase=0, step=0, detune=0, gain=0, target=0, pan=0;
    };
    std::array<Voice,12> voices{};
    std::array<Pad,8> pads{};
    int cursor=0, last=-1;
    bool sleep;
    Random rng;
    double root, tick, release, hammer, swell, glide;
    double keys=0, strings=0;
    double pitch(int note) const {return root*std::exp2(note/12.);}
    void play(int note,double velocity,double pan){
        auto& v=voices[cursor];
        cursor=(cursor+1)%voices.size();
        v={0,pitch(note),velocity,1,std::sqrt(1-pan),std::sqrt(1+pan)};
    }
    void event(int index) {
        // Focus: G#m7, Emaj7, Badd9, F#sus4. Sleep: Gmaj7, Em7, Cmaj7, Dsus4.
        constexpr int focus[4][4]={{12,15,19,22},{8,15,19,24},{15,19,22,29},{10,17,22,27}};
        constexpr int night[4][4]={{12,16,19,23},{9,16,19,26},{5,12,16,23},{7,14,19,21}};
        constexpr int bright[4][4]={{24,27,31,34},{24,27,31,32},{22,27,29,31},{22,24,29,34}};
        constexpr int mellow[4][4]={{24,26,28,31},{21,24,28,31},{24,28,29,31},{19,21,26,31}};
        constexpr int line[4][7]={{0,2,3,2,1,2,0},{0,2,3,2,1,0,1},
                                  {1,2,4,3,2,1,0},{2,1,0,1,2,1,0}};
        constexpr int times[]={0,3,4,6,9,10,12};
        constexpr double accent[]={.88,.52,.82,.6,.53,.75,.64};
        const int section=(index/16)%4, slot=index%16;
        const int* chord=sleep?night[section]:focus[section];
        if(!slot) {
            for(auto& pad:pads) pad.target=0;
            for(int i=0;i<4;++i){
                auto& p=pads[4*(section%2)+i];
                p.step=pitch(chord[i]);
                p.pan=(i%2?1.:-1.)*(.12+.08*i);
                p.target=i==0?.83:1.;
            }
        }
        // Keep the first two statements recognizable; vary the answering notes.
        for(int i=0;i<7;++i) if(slot==times[i]){
            const double chance=rng.next();
            if((sleep && (i==1 || i==4)) || (i==5 && chance<.23)) break;
            int tone=line[section][i];
            if(index>=64 && i>=3 && chance>.67) tone=(tone+1)%4;
            const int note=sleep?mellow[section][tone]:bright[section][tone];
            play(note,accent[i]*(.94+.1*rng.next()),.16*rng.white());
            if(i==0 || i==5) play(chord[0],.37,-.2);
            break;
        }
    }
    static void advance(double& p,double step){
        p+=step;
        if(p>=tau) p-=tau;
    }
public:
    Keys(int rate,bool night,uint32_t seed):sleep(night),rng{seed^0x962c4a11u},
        root(tau*(night?98.:103.41)/rate),tick(night?.71875:.46875),
        release(std::exp(-1./(rate*(night?1.3:.96)))),hammer(std::exp(-1./(rate*(night?.075:.024)))),
        swell(lp(.23,rate)),glide(lp(.65,rate)) {}
    void add(Stereo& out,double time,double piano,double pad,double space){
        const int index=int(time/tick);
        if(last!=index){
            event(index);
            last=index;
        }
        if(!keys && !strings && !piano && !pad){
            if(voices[(cursor+voices.size()-1)%voices.size()].env) voices.fill({});
            return;
        }
        keys=lerp(keys,piano,glide);
        strings=lerp(strings,pad,glide);
        if(!piano && keys<1e-7) keys=0;
        if(!pad && strings<1e-7) strings=0;
        Stereo notes{}, bed{};
        for(auto& v:voices){
            if(v.env<.0001) continue;
            advance(v.phase,v.step);
            v.env*=release;
            v.strike*=hammer;
            const double attack=1-v.strike;
            const double tine=.23*v.env*v.env*std::sin(2*v.phase);
            const double sound=attack*v.env*(std::sin(v.phase+tine)+.14*v.env*std::sin(2*v.phase));
            notes.l+=sound*v.left;
            notes.r+=sound*v.right;
        }
        for(auto& p:pads){
            if(p.target==0 && p.gain<.00001) continue;
            p.gain=lerp(p.gain,p.target,swell);
            advance(p.phase,p.step);
            advance(p.detune,p.step*(1+.002*p.pan));
            const double a=std::sin(p.phase), b=std::sin(p.detune);
            bed.l+=p.gain*(.7*a+.3*b)*(1-p.pan);
            bed.r+=p.gain*(.3*a+.7*b)*(1+p.pan);
        }
        const double level=.095*keys*(.65+.35*space);
        out.l+=level*notes.l+.033*strings*space*bed.l;
        out.r+=level*notes.r+.033*strings*space*bed.r;
    }
};
}
