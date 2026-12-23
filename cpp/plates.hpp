#pragma once

namespace liftmate {
constexpr int maxKinds = 8;
constexpr int maxPieces = 20;
struct Stock {
    double kg;
    int pieces; // total number of individual plates
};
struct Plan {
    double kg;
    int counts[maxKinds]; // on ONE side, in input order
    int pairs;
    bool exact;
};

// Returns false for invalid input. Calls share a fixed scratch area, so
// serialize calls within each WASM instance (or native process).
bool solve(double target, double bar, const Stock* stock, int size, Plan& result);
}
