#include "plates.hpp"

using namespace liftmate;

// One synchronous call per instance. JS writes [kg, pieces] pairs, then
// copies [kg, exact, pairs, ...counts] out of the same fixed-size buffer.
static double buffer[2 * maxKinds];
static_assert(3 + maxKinds <= 2 * maxKinds);

extern "C" double* plate_buffer() { return buffer; }

extern "C" int plate_solve(double target, double bar, int size) {
    if (size < 0 || size > maxKinds) return 0;
    Stock stock[maxKinds];
    for (int i = 0; i < size; ++i) {
        const double count = buffer[2*i+1];
        if (!(count >= 0 && count <= maxPieces) || count != static_cast<int>(count))
            return 0;
        stock[i] = {buffer[2*i], static_cast<int>(count)};
    }
    Plan plan;
    if (!solve(target, bar, stock, size, plan)) return 0;
    buffer[0] = plan.kg;
    buffer[1] = plan.exact;
    buffer[2] = plan.pairs;
    for (int i = 0; i < size; ++i) buffer[3+i] = plan.counts[i];
    return 1;
}
