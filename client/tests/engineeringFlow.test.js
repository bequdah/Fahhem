import test from 'node:test';
import assert from 'node:assert/strict';
import { pathFor } from '../src/services/engineeringFlow.js';
test('a cache hit skips generation and saving; a miss includes both',()=>{
  assert.deepEqual(pathFor({kind:'cached'},true),['browser','api','auth','rate','cache','hit','response']);
  assert.deepEqual(pathFor({kind:'cached'},false),['browser','api','auth','rate','cache','quota','gemini','save','response']);
});
test('direct Supabase, uncached Ask, and public health use distinct paths',()=>{
  for (const hit of [true,false]) {
    assert.deepEqual(pathFor({kind:'direct'},hit),['browser','supabase','response']);
    assert.deepEqual(pathFor({kind:'uncached'},hit),['browser','api','auth','rate','quota','gemini','response']);
    assert.deepEqual(pathFor({kind:'health'},hit),['browser','api','response']);
  }
});
