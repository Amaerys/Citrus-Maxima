// A localStorage for Node, so the browser modules load in tests.
globalThis.localStorage ??= { _m: {}, getItem(k) { return this._m[k] ?? null; }, setItem(k, v) { this._m[k] = String(v); }, removeItem(k) { delete this._m[k]; }, key(i) { return Object.keys(this._m)[i] ?? null; }, get length() { return Object.keys(this._m).length; } };
