#include "plates.hpp"
#include <stdint.h>

namespace liftmate {
namespace {
// 8 * 20 * 2000 * 10^12 fits in int64_t. Integer sums preserve fractional
// plates converted from pounds even when many copies are used together.
using Mass = int64_t;
constexpr Mass scale = 1000000000000LL;
constexpr Mass tolerance = scale / 100000000; // 1e-8 kg
constexpr int capacity = 11 * 11 * 11 * 11; // 0..10 pairs for up to four kinds
static_assert(maxKinds == 8 && maxPieces == 20);

bool valid(double kg) { return kg >= 0.001 && kg <= 2000; }
Mass units(double kg) { return static_cast<Mass>(kg * scale + 0.5); }

struct Choice {
    Mass added;
    int pairs;
    uint32_t mask; // four bits per denomination, since a count is in 0..10
};

Choice right[capacity], scratch[capacity];

// Prefer earlier denominations on equal pair counts. The first input row
// occupies the highest nibble, so comparing masks compares counts in order.
int shift(int i) { return 4 * (maxKinds - 1 - i); }
bool fewer(const Choice& a, const Choice& b) {
    return a.pairs < b.pairs || (a.pairs == b.pairs && a.mask > b.mask);
}

// A freestanding merge sort keeps the WASM module independent of libc.
// Equal masses sort by pair count so the first entry is always optimal.
void sort(Choice* a, int n) {
    if (n < 2) return;
    const int mid = n / 2;
    sort(a, mid);
    sort(a + mid, n - mid);
    int i = 0, j = mid;
    for (int k = 0; k < n; ++k) {
        const bool takeLeft = j == n || (i < mid &&
            (a[i].added < a[j].added ||
            (a[i].added == a[j].added && fewer(a[i], a[j]))));
        scratch[k] = takeLeft ? a[i++] : a[j++];
    }
    for (int k = 0; k < n; ++k) a[k] = scratch[k];
}

template<class Visit>
void enumerate(const Stock* stock, int i, int end, Choice part, const Visit& visit) {
    if (i == end) {
        visit(part);
        return;
    }
    const Mass pair = 2 * units(stock[i].kg);
    for (int n = 0; n <= stock[i].pieces / 2; ++n) {
        enumerate(stock, i+1, end, {part.added + pair*n, part.pairs + n,
                  part.mask | (static_cast<uint32_t>(n) << shift(i))}, visit);
    }
}
}

bool solve(double target, double bar, const Stock* stock, int size, Plan& result) {
    if (!valid(target) || !valid(bar) || size < 0 || size > maxKinds ||
        (size && !stock)) return false;
    for (int i = 0; i < size; ++i) {
        if (!valid(stock[i].kg) || stock[i].pieces < 0 || stock[i].pieces > maxPieces)
            return false;
    }

    const int mid = (size + 1) / 2;
    int length = 0;
    enumerate(stock, mid, size, {}, [&](Choice c) { right[length++] = c; });
    sort(right, length);
    int unique = 0;
    for (int i = 0; i < length; ++i) {
        if (!unique || right[unique-1].added != right[i].added)
            right[unique++] = right[i];
    }

    const Mass goal = units(target) - units(bar);
    Mass distance = INT64_MAX;
    Choice best{};
    enumerate(stock, 0, mid, {}, [&](Choice left) {
        int lo = 0, hi = unique;
        while (lo < hi) {
            const int m = (lo + hi) / 2;
            if (left.added + right[m].added < goal) lo = m + 1;
            else hi = m;
        }
        // Only the two neighbours around the target can be closest.
        for (int i = lo - 1; i <= lo; ++i) {
            if (i < 0 || i >= unique) continue;
            const Mass added = left.added + right[i].added;
            const Mass diff = added > goal ? added - goal : goal - added;
            const Choice candidate{added, left.pairs + right[i].pairs, left.mask | right[i].mask};
            if (diff < distance || (diff == distance &&
                (added < best.added || (added == best.added && fewer(candidate,best))))) {
                distance = diff;
                best = candidate;
            }
        }
    });
    result.kg = bar + static_cast<double>(best.added) / scale;
    result.exact = distance <= tolerance;
    result.pairs = best.pairs;
    for (int i = 0; i < maxKinds; ++i)
        result.counts[i] = (best.mask >> shift(i)) & 15;
    return true;
}
}
