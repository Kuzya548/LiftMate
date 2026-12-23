#include "plates.hpp"
#include <cassert>
#include <cmath>
#include <iostream>
#include <tuple>

using namespace liftmate;
// Independent exhaustive reference for the same 300 targets as the WASM suite.
static void compareWithEnumeration() {
    const Stock stock[] = {{5,4},{4,6},{3,5},{1.25,2},{0.5,3}};
    for (double goal = 15; goal < 90; goal += 0.25) {
        auto best = std::make_tuple(1e9,0.0,0);
        for (int a=0; a<=2; ++a)
        for (int b=0; b<=3; ++b)
        for (int c=0; c<=2; ++c)
        for (int d=0; d<=1; ++d)
        for (int e=0; e<=1; ++e) {
            double kg = 20 + 10*a + 8*b + 6*c + 2.5*d + e;
            auto rank = std::make_tuple(std::abs(kg-goal),kg,a+b+c+d+e);
            if (rank < best) best = rank;
        }
        Plan p;
        assert(solve(goal,20,stock,5,p));
        assert(p.kg == std::get<1>(best) && p.pairs == std::get<2>(best));
        double loaded = 20;
        for (int i=0; i<5; ++i) {
            assert(p.counts[i] >= 0 && p.counts[i]*2 <= stock[i].pieces);
            loaded += 2*p.counts[i]*stock[i].kg;
        }
        assert(loaded == p.kg);
    }
}

int main() {
    compareWithEnumeration();
    Plan p;
    const Stock nonGreedy[] = {{5,2},{3,4}};
    assert(solve(32,20,nonGreedy,2,p) && p.exact && p.kg == 32);
    assert(p.pairs == 2 && p.counts[0] == 0 && p.counts[1] == 2);
    assert(solve(25,20,nonGreedy,1,p) && !p.exact && p.kg == 20);
    assert(solve(15,20,nullptr,0,p) && p.kg == 20 && p.pairs == 0);
    const Stock odd[] = {{1.25,4},{2.5,3}};
    assert(solve(25,20,odd,2,p) && p.pairs == 1 && p.counts[1] == 1);
    assert(solve(55,20,odd,2,p) && p.kg == 30 && p.pairs == 3);
    const double lb = 0.45359237;
    const Stock pounds[] = {{2.5*lb,4}};
    assert(solve(55*lb,45*lb,pounds,1,p) && p.exact);
    assert(std::abs(p.kg/lb - 55) < 1e-8);
    const Stock bad[] = {{2,21}};
    assert(!solve(45,20,bad,1,p));
    assert(!solve(45,20,nullptr,1,p));
    assert(!solve(NAN,20,odd,2,p));
    assert(!solve(45,0,odd,2,p));
    Stock full[8];
    for (int i = 0; i < 8; ++i) full[i] = {double(i+1),20};
    assert(!solve(20,20,full,9,p));
    assert(solve(740,20,full,8,p) && p.exact && p.pairs == 80);
    for (int count : p.counts) assert(count == 10);
    for (int i = 0; i < 8; ++i) full[i] = {2000.0-i,20};
    assert(solve(2000,20,full,8,p) && p.pairs == 0);
    std::cout << "Native plate solver OK\n";
}
