import assert from 'node:assert/strict';
import test from 'node:test';
import { matchmakerEndpoint } from './yandex-config.mjs';

test('Yandex room endpoint is opt-in, canonical and public HTTPS DNS only', () => {
  assert.equal(matchmakerEndpoint(undefined),'');
  assert.equal(matchmakerEndpoint(''),'');
  assert.equal(matchmakerEndpoint('https://ROOMS.example.com:443/'),'https://rooms.example.com');
  for(const value of [
    'http://rooms.example.com','https://room','https://localhost','https://foo.localhost',
    'https://room.local','https://room.lan','https://router.home.arpa','https://127.0.0.1',
    'https://192.168.1.1','https://[::1]','https://name:secret@rooms.example.com',
    'https://rooms.example.com/api','https://rooms.example.com/?name=x','https://rooms.example.com/#abc',
    ' https://rooms.example.com','https://rooms..example.com','https://rooms.example.com.',
  ]) assert.throws(()=>matchmakerEndpoint(value),/public HTTPS DNS origin/);
});

test('a non-default HTTPS port is allowed only for a controlled review build', () => {
  assert.throws(()=>matchmakerEndpoint('https://rooms.example.com:8766'),/preview or --check/);
  assert.equal(matchmakerEndpoint('https://rooms.example.com:8766',{allowTestPort:true}),'https://rooms.example.com:8766');
  assert.throws(()=>matchmakerEndpoint('https://localhost:8766',{allowTestPort:true}),/public HTTPS DNS/);
});
