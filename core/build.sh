#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
em++ core/bridge.cpp -std=c++17 -O3 \
  -sSTANDALONE_WASM=1 -sALLOW_MEMORY_GROWTH=0 -sINITIAL_MEMORY=33554432 \
  -sEXPORTED_FUNCTIONS='["_malloc","_free","_lab_create","_lab_destroy","_lab_mix","_lab_render","_lab_step","_lab_pad","_lab_lastpad"]' \
  --no-entry -o core/engine.wasm
