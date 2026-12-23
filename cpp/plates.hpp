#pragma once

namespace liftmate {
constexpr int maxKinds = 8;
constexpr int maxPieces = 20;
struct Stock {
    double kg;
    int pieces;
};
struct Plan {
    double kg;
    int counts[maxKinds];
    int pairs;
    bool exact;
};

bool solve(double target, double bar, const Stock* stock, int size, Plan& result);
}
