#include "../core/scene.h"
#include <cassert>
using namespace noizient;
int main() {
    for(bool sleep:{true,false}) {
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
