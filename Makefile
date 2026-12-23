CXX ?= c++
WASM_CXX ?= clang++
WASM_LD ?= wasm-ld
WASM_FLAGS = -std=c++17 -O3 -ffreestanding -fno-exceptions -fno-rtti -Wall -Wextra
ifeq (,$(findstring em++,$(WASM_CXX)))
WASM_FLAGS += --target=wasm32
endif

.PHONY: wasm native-test test
wasm:
	@mkdir -p build
	$(WASM_CXX) $(WASM_FLAGS) -c cpp/plates.cpp -o build/plates.o
	$(WASM_CXX) $(WASM_FLAGS) -c cpp/wasm.cpp -o build/wasm.o
	$(WASM_LD) --no-entry --strip-all --export-memory --export=plate_buffer --export=plate_solve build/plates.o build/wasm.o -o src/plates.wasm

native-test:
	@mkdir -p build
	$(CXX) -std=c++17 -Wall -Wextra -pedantic -O2 cpp/plates.cpp cpp/plates_test.cpp -o build/plates_test
	./build/plates_test

test: native-test
	node --test --test-isolation=none tests/*.test.mjs
