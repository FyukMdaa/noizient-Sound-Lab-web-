#include "../core/scene.h"
#include <cassert>
using namespace noizient;
int main() {
    for(bool sleep:{true,false}) {
        Score score(sleep,42), repeat(sleep,42);
        int motif[4]{};
        for(int step=0;step<3200;++step){
            score.select(step);
            repeat.select(step);
            assert(score.degree==repeat.degree && score.degree>=0 && score.degree<5);
            const int pos=step%32;
            if(pos<4) motif[pos]=score.degree;
            if(pos>=8 && pos<12) assert(motif[pos-8]==score.degree);
            if(pos==27) assert(score.degree==0);
            if(pos%8>=6) assert(score.rest);
        }
        Balance balance(48000);
        for(int i=0;i<96000;++i){
            Stereo input{.3,.3};
            balance.level(input,1);
            assert(input.l==input.r && input.l<=.3);
            if(i==95999) assert(input.l<.091);
        }
        Scene scene(48000,sleep,42);
        scene.set(9,100);
        scene.set(10,50);
        scene.control(0,{0,50,50});
        const auto before=scene.mix;
        scene.control(600ull*48000,{0,50,50});
        assert(scene.mix[0]==0);
        assert(sleep ? scene.mix[2]<before[2] : scene.mix[2]>before[2]);
        scene.set(7,100);
        double tail=0,last=0;
        for(int i=0;i<48000*8;i++){
            Stereo s{i==24000?1.:0.,0};
            scene.process(s,i);
            const double peak=std::max(std::abs(s.l),std::abs(s.r));
            assert(std::isfinite(peak) && peak<=1);
            if(i>24000) tail=std::max(tail,peak);
            if(i>=48000*7) last=std::max(last,peak);
        }
        assert(tail>.01 && last<1e-7);
    }
}
