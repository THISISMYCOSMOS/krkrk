var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// node_modules/base64-js/index.js
var require_base64_js = __commonJS({
  "node_modules/base64-js/index.js"(exports) {
    "use strict";
    init_shim();
    exports.byteLength = byteLength;
    exports.toByteArray = toByteArray;
    exports.fromByteArray = fromByteArray;
    var lookup = [];
    var revLookup = [];
    var Arr = typeof Uint8Array !== "undefined" ? Uint8Array : Array;
    var code = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    for (i = 0, len = code.length; i < len; ++i) {
      lookup[i] = code[i];
      revLookup[code.charCodeAt(i)] = i;
    }
    var i;
    var len;
    revLookup["-".charCodeAt(0)] = 62;
    revLookup["_".charCodeAt(0)] = 63;
    function getLens(b64) {
      var len2 = b64.length;
      if (len2 % 4 > 0) {
        throw new Error("Invalid string. Length must be a multiple of 4");
      }
      var validLen = b64.indexOf("=");
      if (validLen === -1) validLen = len2;
      var placeHoldersLen = validLen === len2 ? 0 : 4 - validLen % 4;
      return [validLen, placeHoldersLen];
    }
    function byteLength(b64) {
      var lens = getLens(b64);
      var validLen = lens[0];
      var placeHoldersLen = lens[1];
      return (validLen + placeHoldersLen) * 3 / 4 - placeHoldersLen;
    }
    function _byteLength(b64, validLen, placeHoldersLen) {
      return (validLen + placeHoldersLen) * 3 / 4 - placeHoldersLen;
    }
    function toByteArray(b64) {
      var tmp;
      var lens = getLens(b64);
      var validLen = lens[0];
      var placeHoldersLen = lens[1];
      var arr = new Arr(_byteLength(b64, validLen, placeHoldersLen));
      var curByte = 0;
      var len2 = placeHoldersLen > 0 ? validLen - 4 : validLen;
      var i2;
      for (i2 = 0; i2 < len2; i2 += 4) {
        tmp = revLookup[b64.charCodeAt(i2)] << 18 | revLookup[b64.charCodeAt(i2 + 1)] << 12 | revLookup[b64.charCodeAt(i2 + 2)] << 6 | revLookup[b64.charCodeAt(i2 + 3)];
        arr[curByte++] = tmp >> 16 & 255;
        arr[curByte++] = tmp >> 8 & 255;
        arr[curByte++] = tmp & 255;
      }
      if (placeHoldersLen === 2) {
        tmp = revLookup[b64.charCodeAt(i2)] << 2 | revLookup[b64.charCodeAt(i2 + 1)] >> 4;
        arr[curByte++] = tmp & 255;
      }
      if (placeHoldersLen === 1) {
        tmp = revLookup[b64.charCodeAt(i2)] << 10 | revLookup[b64.charCodeAt(i2 + 1)] << 4 | revLookup[b64.charCodeAt(i2 + 2)] >> 2;
        arr[curByte++] = tmp >> 8 & 255;
        arr[curByte++] = tmp & 255;
      }
      return arr;
    }
    function tripletToBase64(num) {
      return lookup[num >> 18 & 63] + lookup[num >> 12 & 63] + lookup[num >> 6 & 63] + lookup[num & 63];
    }
    function encodeChunk(uint8, start, end) {
      var tmp;
      var output = [];
      for (var i2 = start; i2 < end; i2 += 3) {
        tmp = (uint8[i2] << 16 & 16711680) + (uint8[i2 + 1] << 8 & 65280) + (uint8[i2 + 2] & 255);
        output.push(tripletToBase64(tmp));
      }
      return output.join("");
    }
    function fromByteArray(uint8) {
      var tmp;
      var len2 = uint8.length;
      var extraBytes = len2 % 3;
      var parts = [];
      var maxChunkLength = 16383;
      for (var i2 = 0, len22 = len2 - extraBytes; i2 < len22; i2 += maxChunkLength) {
        parts.push(encodeChunk(uint8, i2, i2 + maxChunkLength > len22 ? len22 : i2 + maxChunkLength));
      }
      if (extraBytes === 1) {
        tmp = uint8[len2 - 1];
        parts.push(
          lookup[tmp >> 2] + lookup[tmp << 4 & 63] + "=="
        );
      } else if (extraBytes === 2) {
        tmp = (uint8[len2 - 2] << 8) + uint8[len2 - 1];
        parts.push(
          lookup[tmp >> 10] + lookup[tmp >> 4 & 63] + lookup[tmp << 2 & 63] + "="
        );
      }
      return parts.join("");
    }
  }
});

// node_modules/ieee754/index.js
var require_ieee754 = __commonJS({
  "node_modules/ieee754/index.js"(exports) {
    init_shim();
    exports.read = function(buffer, offset, isLE2, mLen, nBytes) {
      var e, m;
      var eLen = nBytes * 8 - mLen - 1;
      var eMax = (1 << eLen) - 1;
      var eBias = eMax >> 1;
      var nBits = -7;
      var i = isLE2 ? nBytes - 1 : 0;
      var d = isLE2 ? -1 : 1;
      var s = buffer[offset + i];
      i += d;
      e = s & (1 << -nBits) - 1;
      s >>= -nBits;
      nBits += eLen;
      for (; nBits > 0; e = e * 256 + buffer[offset + i], i += d, nBits -= 8) {
      }
      m = e & (1 << -nBits) - 1;
      e >>= -nBits;
      nBits += mLen;
      for (; nBits > 0; m = m * 256 + buffer[offset + i], i += d, nBits -= 8) {
      }
      if (e === 0) {
        e = 1 - eBias;
      } else if (e === eMax) {
        return m ? NaN : (s ? -1 : 1) * Infinity;
      } else {
        m = m + Math.pow(2, mLen);
        e = e - eBias;
      }
      return (s ? -1 : 1) * m * Math.pow(2, e - mLen);
    };
    exports.write = function(buffer, value, offset, isLE2, mLen, nBytes) {
      var e, m, c;
      var eLen = nBytes * 8 - mLen - 1;
      var eMax = (1 << eLen) - 1;
      var eBias = eMax >> 1;
      var rt = mLen === 23 ? Math.pow(2, -24) - Math.pow(2, -77) : 0;
      var i = isLE2 ? 0 : nBytes - 1;
      var d = isLE2 ? 1 : -1;
      var s = value < 0 || value === 0 && 1 / value < 0 ? 1 : 0;
      value = Math.abs(value);
      if (isNaN(value) || value === Infinity) {
        m = isNaN(value) ? 1 : 0;
        e = eMax;
      } else {
        e = Math.floor(Math.log(value) / Math.LN2);
        if (value * (c = Math.pow(2, -e)) < 1) {
          e--;
          c *= 2;
        }
        if (e + eBias >= 1) {
          value += rt / c;
        } else {
          value += rt * Math.pow(2, 1 - eBias);
        }
        if (value * c >= 2) {
          e++;
          c /= 2;
        }
        if (e + eBias >= eMax) {
          m = 0;
          e = eMax;
        } else if (e + eBias >= 1) {
          m = (value * c - 1) * Math.pow(2, mLen);
          e = e + eBias;
        } else {
          m = value * Math.pow(2, eBias - 1) * Math.pow(2, mLen);
          e = 0;
        }
      }
      for (; mLen >= 8; buffer[offset + i] = m & 255, i += d, m /= 256, mLen -= 8) {
      }
      e = e << mLen | m;
      eLen += mLen;
      for (; eLen > 0; buffer[offset + i] = e & 255, i += d, e /= 256, eLen -= 8) {
      }
      buffer[offset + i - d] |= s * 128;
    };
  }
});

// node_modules/buffer/index.js
var require_buffer = __commonJS({
  "node_modules/buffer/index.js"(exports) {
    "use strict";
    init_shim();
    var base64 = require_base64_js();
    var ieee754 = require_ieee754();
    var customInspectSymbol = typeof Symbol === "function" && typeof Symbol["for"] === "function" ? Symbol["for"]("nodejs.util.inspect.custom") : null;
    exports.Buffer = Buffer5;
    exports.SlowBuffer = SlowBuffer;
    exports.INSPECT_MAX_BYTES = 50;
    var K_MAX_LENGTH = 2147483647;
    exports.kMaxLength = K_MAX_LENGTH;
    Buffer5.TYPED_ARRAY_SUPPORT = typedArraySupport();
    if (!Buffer5.TYPED_ARRAY_SUPPORT && typeof console !== "undefined" && typeof console.error === "function") {
      console.error(
        "This browser lacks typed array (Uint8Array) support which is required by `buffer` v5.x. Use `buffer` v4.x if you require old browser support."
      );
    }
    function typedArraySupport() {
      try {
        const arr = new Uint8Array(1);
        const proto = { foo: function() {
          return 42;
        } };
        Object.setPrototypeOf(proto, Uint8Array.prototype);
        Object.setPrototypeOf(arr, proto);
        return arr.foo() === 42;
      } catch (e) {
        return false;
      }
    }
    Object.defineProperty(Buffer5.prototype, "parent", {
      enumerable: true,
      get: function() {
        if (!Buffer5.isBuffer(this)) return void 0;
        return this.buffer;
      }
    });
    Object.defineProperty(Buffer5.prototype, "offset", {
      enumerable: true,
      get: function() {
        if (!Buffer5.isBuffer(this)) return void 0;
        return this.byteOffset;
      }
    });
    function createBuffer(length) {
      if (length > K_MAX_LENGTH) {
        throw new RangeError('The value "' + length + '" is invalid for option "size"');
      }
      const buf = new Uint8Array(length);
      Object.setPrototypeOf(buf, Buffer5.prototype);
      return buf;
    }
    function Buffer5(arg, encodingOrOffset, length) {
      if (typeof arg === "number") {
        if (typeof encodingOrOffset === "string") {
          throw new TypeError(
            'The "string" argument must be of type string. Received type number'
          );
        }
        return allocUnsafe(arg);
      }
      return from(arg, encodingOrOffset, length);
    }
    Buffer5.poolSize = 8192;
    function from(value, encodingOrOffset, length) {
      if (typeof value === "string") {
        return fromString(value, encodingOrOffset);
      }
      if (ArrayBuffer.isView(value)) {
        return fromArrayView(value);
      }
      if (value == null) {
        throw new TypeError(
          "The first argument must be one of type string, Buffer, ArrayBuffer, Array, or Array-like Object. Received type " + typeof value
        );
      }
      if (isInstance(value, ArrayBuffer) || value && isInstance(value.buffer, ArrayBuffer)) {
        return fromArrayBuffer(value, encodingOrOffset, length);
      }
      if (typeof SharedArrayBuffer !== "undefined" && (isInstance(value, SharedArrayBuffer) || value && isInstance(value.buffer, SharedArrayBuffer))) {
        return fromArrayBuffer(value, encodingOrOffset, length);
      }
      if (typeof value === "number") {
        throw new TypeError(
          'The "value" argument must not be of type number. Received type number'
        );
      }
      const valueOf = value.valueOf && value.valueOf();
      if (valueOf != null && valueOf !== value) {
        return Buffer5.from(valueOf, encodingOrOffset, length);
      }
      const b = fromObject(value);
      if (b) return b;
      if (typeof Symbol !== "undefined" && Symbol.toPrimitive != null && typeof value[Symbol.toPrimitive] === "function") {
        return Buffer5.from(value[Symbol.toPrimitive]("string"), encodingOrOffset, length);
      }
      throw new TypeError(
        "The first argument must be one of type string, Buffer, ArrayBuffer, Array, or Array-like Object. Received type " + typeof value
      );
    }
    Buffer5.from = function(value, encodingOrOffset, length) {
      return from(value, encodingOrOffset, length);
    };
    Object.setPrototypeOf(Buffer5.prototype, Uint8Array.prototype);
    Object.setPrototypeOf(Buffer5, Uint8Array);
    function assertSize(size) {
      if (typeof size !== "number") {
        throw new TypeError('"size" argument must be of type number');
      } else if (size < 0) {
        throw new RangeError('The value "' + size + '" is invalid for option "size"');
      }
    }
    function alloc(size, fill, encoding) {
      assertSize(size);
      if (size <= 0) {
        return createBuffer(size);
      }
      if (fill !== void 0) {
        return typeof encoding === "string" ? createBuffer(size).fill(fill, encoding) : createBuffer(size).fill(fill);
      }
      return createBuffer(size);
    }
    Buffer5.alloc = function(size, fill, encoding) {
      return alloc(size, fill, encoding);
    };
    function allocUnsafe(size) {
      assertSize(size);
      return createBuffer(size < 0 ? 0 : checked(size) | 0);
    }
    Buffer5.allocUnsafe = function(size) {
      return allocUnsafe(size);
    };
    Buffer5.allocUnsafeSlow = function(size) {
      return allocUnsafe(size);
    };
    function fromString(string, encoding) {
      if (typeof encoding !== "string" || encoding === "") {
        encoding = "utf8";
      }
      if (!Buffer5.isEncoding(encoding)) {
        throw new TypeError("Unknown encoding: " + encoding);
      }
      const length = byteLength(string, encoding) | 0;
      let buf = createBuffer(length);
      const actual = buf.write(string, encoding);
      if (actual !== length) {
        buf = buf.slice(0, actual);
      }
      return buf;
    }
    function fromArrayLike(array) {
      const length = array.length < 0 ? 0 : checked(array.length) | 0;
      const buf = createBuffer(length);
      for (let i = 0; i < length; i += 1) {
        buf[i] = array[i] & 255;
      }
      return buf;
    }
    function fromArrayView(arrayView) {
      if (isInstance(arrayView, Uint8Array)) {
        const copy2 = new Uint8Array(arrayView);
        return fromArrayBuffer(copy2.buffer, copy2.byteOffset, copy2.byteLength);
      }
      return fromArrayLike(arrayView);
    }
    function fromArrayBuffer(array, byteOffset, length) {
      if (byteOffset < 0 || array.byteLength < byteOffset) {
        throw new RangeError('"offset" is outside of buffer bounds');
      }
      if (array.byteLength < byteOffset + (length || 0)) {
        throw new RangeError('"length" is outside of buffer bounds');
      }
      let buf;
      if (byteOffset === void 0 && length === void 0) {
        buf = new Uint8Array(array);
      } else if (length === void 0) {
        buf = new Uint8Array(array, byteOffset);
      } else {
        buf = new Uint8Array(array, byteOffset, length);
      }
      Object.setPrototypeOf(buf, Buffer5.prototype);
      return buf;
    }
    function fromObject(obj) {
      if (Buffer5.isBuffer(obj)) {
        const len = checked(obj.length) | 0;
        const buf = createBuffer(len);
        if (buf.length === 0) {
          return buf;
        }
        obj.copy(buf, 0, 0, len);
        return buf;
      }
      if (obj.length !== void 0) {
        if (typeof obj.length !== "number" || numberIsNaN(obj.length)) {
          return createBuffer(0);
        }
        return fromArrayLike(obj);
      }
      if (obj.type === "Buffer" && Array.isArray(obj.data)) {
        return fromArrayLike(obj.data);
      }
    }
    function checked(length) {
      if (length >= K_MAX_LENGTH) {
        throw new RangeError("Attempt to allocate Buffer larger than maximum size: 0x" + K_MAX_LENGTH.toString(16) + " bytes");
      }
      return length | 0;
    }
    function SlowBuffer(length) {
      if (+length != length) {
        length = 0;
      }
      return Buffer5.alloc(+length);
    }
    Buffer5.isBuffer = function isBuffer(b) {
      return b != null && b._isBuffer === true && b !== Buffer5.prototype;
    };
    Buffer5.compare = function compare(a, b) {
      if (isInstance(a, Uint8Array)) a = Buffer5.from(a, a.offset, a.byteLength);
      if (isInstance(b, Uint8Array)) b = Buffer5.from(b, b.offset, b.byteLength);
      if (!Buffer5.isBuffer(a) || !Buffer5.isBuffer(b)) {
        throw new TypeError(
          'The "buf1", "buf2" arguments must be one of type Buffer or Uint8Array'
        );
      }
      if (a === b) return 0;
      let x = a.length;
      let y = b.length;
      for (let i = 0, len = Math.min(x, y); i < len; ++i) {
        if (a[i] !== b[i]) {
          x = a[i];
          y = b[i];
          break;
        }
      }
      if (x < y) return -1;
      if (y < x) return 1;
      return 0;
    };
    Buffer5.isEncoding = function isEncoding(encoding) {
      switch (String(encoding).toLowerCase()) {
        case "hex":
        case "utf8":
        case "utf-8":
        case "ascii":
        case "latin1":
        case "binary":
        case "base64":
        case "ucs2":
        case "ucs-2":
        case "utf16le":
        case "utf-16le":
          return true;
        default:
          return false;
      }
    };
    Buffer5.concat = function concat(list, length) {
      if (!Array.isArray(list)) {
        throw new TypeError('"list" argument must be an Array of Buffers');
      }
      if (list.length === 0) {
        return Buffer5.alloc(0);
      }
      let i;
      if (length === void 0) {
        length = 0;
        for (i = 0; i < list.length; ++i) {
          length += list[i].length;
        }
      }
      const buffer = Buffer5.allocUnsafe(length);
      let pos = 0;
      for (i = 0; i < list.length; ++i) {
        let buf = list[i];
        if (isInstance(buf, Uint8Array)) {
          if (pos + buf.length > buffer.length) {
            if (!Buffer5.isBuffer(buf)) buf = Buffer5.from(buf);
            buf.copy(buffer, pos);
          } else {
            Uint8Array.prototype.set.call(
              buffer,
              buf,
              pos
            );
          }
        } else if (!Buffer5.isBuffer(buf)) {
          throw new TypeError('"list" argument must be an Array of Buffers');
        } else {
          buf.copy(buffer, pos);
        }
        pos += buf.length;
      }
      return buffer;
    };
    function byteLength(string, encoding) {
      if (Buffer5.isBuffer(string)) {
        return string.length;
      }
      if (ArrayBuffer.isView(string) || isInstance(string, ArrayBuffer)) {
        return string.byteLength;
      }
      if (typeof string !== "string") {
        throw new TypeError(
          'The "string" argument must be one of type string, Buffer, or ArrayBuffer. Received type ' + typeof string
        );
      }
      const len = string.length;
      const mustMatch = arguments.length > 2 && arguments[2] === true;
      if (!mustMatch && len === 0) return 0;
      let loweredCase = false;
      for (; ; ) {
        switch (encoding) {
          case "ascii":
          case "latin1":
          case "binary":
            return len;
          case "utf8":
          case "utf-8":
            return utf8ToBytes2(string).length;
          case "ucs2":
          case "ucs-2":
          case "utf16le":
          case "utf-16le":
            return len * 2;
          case "hex":
            return len >>> 1;
          case "base64":
            return base64ToBytes(string).length;
          default:
            if (loweredCase) {
              return mustMatch ? -1 : utf8ToBytes2(string).length;
            }
            encoding = ("" + encoding).toLowerCase();
            loweredCase = true;
        }
      }
    }
    Buffer5.byteLength = byteLength;
    function slowToString(encoding, start, end) {
      let loweredCase = false;
      if (start === void 0 || start < 0) {
        start = 0;
      }
      if (start > this.length) {
        return "";
      }
      if (end === void 0 || end > this.length) {
        end = this.length;
      }
      if (end <= 0) {
        return "";
      }
      end >>>= 0;
      start >>>= 0;
      if (end <= start) {
        return "";
      }
      if (!encoding) encoding = "utf8";
      while (true) {
        switch (encoding) {
          case "hex":
            return hexSlice(this, start, end);
          case "utf8":
          case "utf-8":
            return utf8Slice(this, start, end);
          case "ascii":
            return asciiSlice(this, start, end);
          case "latin1":
          case "binary":
            return latin1Slice(this, start, end);
          case "base64":
            return base64Slice(this, start, end);
          case "ucs2":
          case "ucs-2":
          case "utf16le":
          case "utf-16le":
            return utf16leSlice(this, start, end);
          default:
            if (loweredCase) throw new TypeError("Unknown encoding: " + encoding);
            encoding = (encoding + "").toLowerCase();
            loweredCase = true;
        }
      }
    }
    Buffer5.prototype._isBuffer = true;
    function swap(b, n, m) {
      const i = b[n];
      b[n] = b[m];
      b[m] = i;
    }
    Buffer5.prototype.swap16 = function swap16() {
      const len = this.length;
      if (len % 2 !== 0) {
        throw new RangeError("Buffer size must be a multiple of 16-bits");
      }
      for (let i = 0; i < len; i += 2) {
        swap(this, i, i + 1);
      }
      return this;
    };
    Buffer5.prototype.swap32 = function swap32() {
      const len = this.length;
      if (len % 4 !== 0) {
        throw new RangeError("Buffer size must be a multiple of 32-bits");
      }
      for (let i = 0; i < len; i += 4) {
        swap(this, i, i + 3);
        swap(this, i + 1, i + 2);
      }
      return this;
    };
    Buffer5.prototype.swap64 = function swap64() {
      const len = this.length;
      if (len % 8 !== 0) {
        throw new RangeError("Buffer size must be a multiple of 64-bits");
      }
      for (let i = 0; i < len; i += 8) {
        swap(this, i, i + 7);
        swap(this, i + 1, i + 6);
        swap(this, i + 2, i + 5);
        swap(this, i + 3, i + 4);
      }
      return this;
    };
    Buffer5.prototype.toString = function toString2() {
      const length = this.length;
      if (length === 0) return "";
      if (arguments.length === 0) return utf8Slice(this, 0, length);
      return slowToString.apply(this, arguments);
    };
    Buffer5.prototype.toLocaleString = Buffer5.prototype.toString;
    Buffer5.prototype.equals = function equals(b) {
      if (!Buffer5.isBuffer(b)) throw new TypeError("Argument must be a Buffer");
      if (this === b) return true;
      return Buffer5.compare(this, b) === 0;
    };
    Buffer5.prototype.inspect = function inspect() {
      let str = "";
      const max = exports.INSPECT_MAX_BYTES;
      str = this.toString("hex", 0, max).replace(/(.{2})/g, "$1 ").trim();
      if (this.length > max) str += " ... ";
      return "<Buffer " + str + ">";
    };
    if (customInspectSymbol) {
      Buffer5.prototype[customInspectSymbol] = Buffer5.prototype.inspect;
    }
    Buffer5.prototype.compare = function compare(target, start, end, thisStart, thisEnd) {
      if (isInstance(target, Uint8Array)) {
        target = Buffer5.from(target, target.offset, target.byteLength);
      }
      if (!Buffer5.isBuffer(target)) {
        throw new TypeError(
          'The "target" argument must be one of type Buffer or Uint8Array. Received type ' + typeof target
        );
      }
      if (start === void 0) {
        start = 0;
      }
      if (end === void 0) {
        end = target ? target.length : 0;
      }
      if (thisStart === void 0) {
        thisStart = 0;
      }
      if (thisEnd === void 0) {
        thisEnd = this.length;
      }
      if (start < 0 || end > target.length || thisStart < 0 || thisEnd > this.length) {
        throw new RangeError("out of range index");
      }
      if (thisStart >= thisEnd && start >= end) {
        return 0;
      }
      if (thisStart >= thisEnd) {
        return -1;
      }
      if (start >= end) {
        return 1;
      }
      start >>>= 0;
      end >>>= 0;
      thisStart >>>= 0;
      thisEnd >>>= 0;
      if (this === target) return 0;
      let x = thisEnd - thisStart;
      let y = end - start;
      const len = Math.min(x, y);
      const thisCopy = this.slice(thisStart, thisEnd);
      const targetCopy = target.slice(start, end);
      for (let i = 0; i < len; ++i) {
        if (thisCopy[i] !== targetCopy[i]) {
          x = thisCopy[i];
          y = targetCopy[i];
          break;
        }
      }
      if (x < y) return -1;
      if (y < x) return 1;
      return 0;
    };
    function bidirectionalIndexOf(buffer, val, byteOffset, encoding, dir) {
      if (buffer.length === 0) return -1;
      if (typeof byteOffset === "string") {
        encoding = byteOffset;
        byteOffset = 0;
      } else if (byteOffset > 2147483647) {
        byteOffset = 2147483647;
      } else if (byteOffset < -2147483648) {
        byteOffset = -2147483648;
      }
      byteOffset = +byteOffset;
      if (numberIsNaN(byteOffset)) {
        byteOffset = dir ? 0 : buffer.length - 1;
      }
      if (byteOffset < 0) byteOffset = buffer.length + byteOffset;
      if (byteOffset >= buffer.length) {
        if (dir) return -1;
        else byteOffset = buffer.length - 1;
      } else if (byteOffset < 0) {
        if (dir) byteOffset = 0;
        else return -1;
      }
      if (typeof val === "string") {
        val = Buffer5.from(val, encoding);
      }
      if (Buffer5.isBuffer(val)) {
        if (val.length === 0) {
          return -1;
        }
        return arrayIndexOf(buffer, val, byteOffset, encoding, dir);
      } else if (typeof val === "number") {
        val = val & 255;
        if (typeof Uint8Array.prototype.indexOf === "function") {
          if (dir) {
            return Uint8Array.prototype.indexOf.call(buffer, val, byteOffset);
          } else {
            return Uint8Array.prototype.lastIndexOf.call(buffer, val, byteOffset);
          }
        }
        return arrayIndexOf(buffer, [val], byteOffset, encoding, dir);
      }
      throw new TypeError("val must be string, number or Buffer");
    }
    function arrayIndexOf(arr, val, byteOffset, encoding, dir) {
      let indexSize = 1;
      let arrLength = arr.length;
      let valLength = val.length;
      if (encoding !== void 0) {
        encoding = String(encoding).toLowerCase();
        if (encoding === "ucs2" || encoding === "ucs-2" || encoding === "utf16le" || encoding === "utf-16le") {
          if (arr.length < 2 || val.length < 2) {
            return -1;
          }
          indexSize = 2;
          arrLength /= 2;
          valLength /= 2;
          byteOffset /= 2;
        }
      }
      function read(buf, i2) {
        if (indexSize === 1) {
          return buf[i2];
        } else {
          return buf.readUInt16BE(i2 * indexSize);
        }
      }
      let i;
      if (dir) {
        let foundIndex = -1;
        for (i = byteOffset; i < arrLength; i++) {
          if (read(arr, i) === read(val, foundIndex === -1 ? 0 : i - foundIndex)) {
            if (foundIndex === -1) foundIndex = i;
            if (i - foundIndex + 1 === valLength) return foundIndex * indexSize;
          } else {
            if (foundIndex !== -1) i -= i - foundIndex;
            foundIndex = -1;
          }
        }
      } else {
        if (byteOffset + valLength > arrLength) byteOffset = arrLength - valLength;
        for (i = byteOffset; i >= 0; i--) {
          let found = true;
          for (let j = 0; j < valLength; j++) {
            if (read(arr, i + j) !== read(val, j)) {
              found = false;
              break;
            }
          }
          if (found) return i;
        }
      }
      return -1;
    }
    Buffer5.prototype.includes = function includes2(val, byteOffset, encoding) {
      return this.indexOf(val, byteOffset, encoding) !== -1;
    };
    Buffer5.prototype.indexOf = function indexOf(val, byteOffset, encoding) {
      return bidirectionalIndexOf(this, val, byteOffset, encoding, true);
    };
    Buffer5.prototype.lastIndexOf = function lastIndexOf(val, byteOffset, encoding) {
      return bidirectionalIndexOf(this, val, byteOffset, encoding, false);
    };
    function hexWrite(buf, string, offset, length) {
      offset = Number(offset) || 0;
      const remaining = buf.length - offset;
      if (!length) {
        length = remaining;
      } else {
        length = Number(length);
        if (length > remaining) {
          length = remaining;
        }
      }
      const strLen = string.length;
      if (length > strLen / 2) {
        length = strLen / 2;
      }
      let i;
      for (i = 0; i < length; ++i) {
        const parsed = parseInt(string.substr(i * 2, 2), 16);
        if (numberIsNaN(parsed)) return i;
        buf[offset + i] = parsed;
      }
      return i;
    }
    function utf8Write(buf, string, offset, length) {
      return blitBuffer(utf8ToBytes2(string, buf.length - offset), buf, offset, length);
    }
    function asciiWrite(buf, string, offset, length) {
      return blitBuffer(asciiToBytes(string), buf, offset, length);
    }
    function base64Write(buf, string, offset, length) {
      return blitBuffer(base64ToBytes(string), buf, offset, length);
    }
    function ucs2Write(buf, string, offset, length) {
      return blitBuffer(utf16leToBytes(string, buf.length - offset), buf, offset, length);
    }
    Buffer5.prototype.write = function write(string, offset, length, encoding) {
      if (offset === void 0) {
        encoding = "utf8";
        length = this.length;
        offset = 0;
      } else if (length === void 0 && typeof offset === "string") {
        encoding = offset;
        length = this.length;
        offset = 0;
      } else if (isFinite(offset)) {
        offset = offset >>> 0;
        if (isFinite(length)) {
          length = length >>> 0;
          if (encoding === void 0) encoding = "utf8";
        } else {
          encoding = length;
          length = void 0;
        }
      } else {
        throw new Error(
          "Buffer.write(string, encoding, offset[, length]) is no longer supported"
        );
      }
      const remaining = this.length - offset;
      if (length === void 0 || length > remaining) length = remaining;
      if (string.length > 0 && (length < 0 || offset < 0) || offset > this.length) {
        throw new RangeError("Attempt to write outside buffer bounds");
      }
      if (!encoding) encoding = "utf8";
      let loweredCase = false;
      for (; ; ) {
        switch (encoding) {
          case "hex":
            return hexWrite(this, string, offset, length);
          case "utf8":
          case "utf-8":
            return utf8Write(this, string, offset, length);
          case "ascii":
          case "latin1":
          case "binary":
            return asciiWrite(this, string, offset, length);
          case "base64":
            return base64Write(this, string, offset, length);
          case "ucs2":
          case "ucs-2":
          case "utf16le":
          case "utf-16le":
            return ucs2Write(this, string, offset, length);
          default:
            if (loweredCase) throw new TypeError("Unknown encoding: " + encoding);
            encoding = ("" + encoding).toLowerCase();
            loweredCase = true;
        }
      }
    };
    Buffer5.prototype.toJSON = function toJSON() {
      return {
        type: "Buffer",
        data: Array.prototype.slice.call(this._arr || this, 0)
      };
    };
    function base64Slice(buf, start, end) {
      if (start === 0 && end === buf.length) {
        return base64.fromByteArray(buf);
      } else {
        return base64.fromByteArray(buf.slice(start, end));
      }
    }
    function utf8Slice(buf, start, end) {
      end = Math.min(buf.length, end);
      const res = [];
      let i = start;
      while (i < end) {
        const firstByte = buf[i];
        let codePoint = null;
        let bytesPerSequence = firstByte > 239 ? 4 : firstByte > 223 ? 3 : firstByte > 191 ? 2 : 1;
        if (i + bytesPerSequence <= end) {
          let secondByte, thirdByte, fourthByte, tempCodePoint;
          switch (bytesPerSequence) {
            case 1:
              if (firstByte < 128) {
                codePoint = firstByte;
              }
              break;
            case 2:
              secondByte = buf[i + 1];
              if ((secondByte & 192) === 128) {
                tempCodePoint = (firstByte & 31) << 6 | secondByte & 63;
                if (tempCodePoint > 127) {
                  codePoint = tempCodePoint;
                }
              }
              break;
            case 3:
              secondByte = buf[i + 1];
              thirdByte = buf[i + 2];
              if ((secondByte & 192) === 128 && (thirdByte & 192) === 128) {
                tempCodePoint = (firstByte & 15) << 12 | (secondByte & 63) << 6 | thirdByte & 63;
                if (tempCodePoint > 2047 && (tempCodePoint < 55296 || tempCodePoint > 57343)) {
                  codePoint = tempCodePoint;
                }
              }
              break;
            case 4:
              secondByte = buf[i + 1];
              thirdByte = buf[i + 2];
              fourthByte = buf[i + 3];
              if ((secondByte & 192) === 128 && (thirdByte & 192) === 128 && (fourthByte & 192) === 128) {
                tempCodePoint = (firstByte & 15) << 18 | (secondByte & 63) << 12 | (thirdByte & 63) << 6 | fourthByte & 63;
                if (tempCodePoint > 65535 && tempCodePoint < 1114112) {
                  codePoint = tempCodePoint;
                }
              }
          }
        }
        if (codePoint === null) {
          codePoint = 65533;
          bytesPerSequence = 1;
        } else if (codePoint > 65535) {
          codePoint -= 65536;
          res.push(codePoint >>> 10 & 1023 | 55296);
          codePoint = 56320 | codePoint & 1023;
        }
        res.push(codePoint);
        i += bytesPerSequence;
      }
      return decodeCodePointsArray(res);
    }
    var MAX_ARGUMENTS_LENGTH = 4096;
    function decodeCodePointsArray(codePoints) {
      const len = codePoints.length;
      if (len <= MAX_ARGUMENTS_LENGTH) {
        return String.fromCharCode.apply(String, codePoints);
      }
      let res = "";
      let i = 0;
      while (i < len) {
        res += String.fromCharCode.apply(
          String,
          codePoints.slice(i, i += MAX_ARGUMENTS_LENGTH)
        );
      }
      return res;
    }
    function asciiSlice(buf, start, end) {
      let ret = "";
      end = Math.min(buf.length, end);
      for (let i = start; i < end; ++i) {
        ret += String.fromCharCode(buf[i] & 127);
      }
      return ret;
    }
    function latin1Slice(buf, start, end) {
      let ret = "";
      end = Math.min(buf.length, end);
      for (let i = start; i < end; ++i) {
        ret += String.fromCharCode(buf[i]);
      }
      return ret;
    }
    function hexSlice(buf, start, end) {
      const len = buf.length;
      if (!start || start < 0) start = 0;
      if (!end || end < 0 || end > len) end = len;
      let out = "";
      for (let i = start; i < end; ++i) {
        out += hexSliceLookupTable[buf[i]];
      }
      return out;
    }
    function utf16leSlice(buf, start, end) {
      const bytes = buf.slice(start, end);
      let res = "";
      for (let i = 0; i < bytes.length - 1; i += 2) {
        res += String.fromCharCode(bytes[i] + bytes[i + 1] * 256);
      }
      return res;
    }
    Buffer5.prototype.slice = function slice(start, end) {
      const len = this.length;
      start = ~~start;
      end = end === void 0 ? len : ~~end;
      if (start < 0) {
        start += len;
        if (start < 0) start = 0;
      } else if (start > len) {
        start = len;
      }
      if (end < 0) {
        end += len;
        if (end < 0) end = 0;
      } else if (end > len) {
        end = len;
      }
      if (end < start) end = start;
      const newBuf = this.subarray(start, end);
      Object.setPrototypeOf(newBuf, Buffer5.prototype);
      return newBuf;
    };
    function checkOffset(offset, ext, length) {
      if (offset % 1 !== 0 || offset < 0) throw new RangeError("offset is not uint");
      if (offset + ext > length) throw new RangeError("Trying to access beyond buffer length");
    }
    Buffer5.prototype.readUintLE = Buffer5.prototype.readUIntLE = function readUIntLE(offset, byteLength2, noAssert) {
      offset = offset >>> 0;
      byteLength2 = byteLength2 >>> 0;
      if (!noAssert) checkOffset(offset, byteLength2, this.length);
      let val = this[offset];
      let mul3 = 1;
      let i = 0;
      while (++i < byteLength2 && (mul3 *= 256)) {
        val += this[offset + i] * mul3;
      }
      return val;
    };
    Buffer5.prototype.readUintBE = Buffer5.prototype.readUIntBE = function readUIntBE(offset, byteLength2, noAssert) {
      offset = offset >>> 0;
      byteLength2 = byteLength2 >>> 0;
      if (!noAssert) {
        checkOffset(offset, byteLength2, this.length);
      }
      let val = this[offset + --byteLength2];
      let mul3 = 1;
      while (byteLength2 > 0 && (mul3 *= 256)) {
        val += this[offset + --byteLength2] * mul3;
      }
      return val;
    };
    Buffer5.prototype.readUint8 = Buffer5.prototype.readUInt8 = function readUInt8(offset, noAssert) {
      offset = offset >>> 0;
      if (!noAssert) checkOffset(offset, 1, this.length);
      return this[offset];
    };
    Buffer5.prototype.readUint16LE = Buffer5.prototype.readUInt16LE = function readUInt16LE(offset, noAssert) {
      offset = offset >>> 0;
      if (!noAssert) checkOffset(offset, 2, this.length);
      return this[offset] | this[offset + 1] << 8;
    };
    Buffer5.prototype.readUint16BE = Buffer5.prototype.readUInt16BE = function readUInt16BE(offset, noAssert) {
      offset = offset >>> 0;
      if (!noAssert) checkOffset(offset, 2, this.length);
      return this[offset] << 8 | this[offset + 1];
    };
    Buffer5.prototype.readUint32LE = Buffer5.prototype.readUInt32LE = function readUInt32LE(offset, noAssert) {
      offset = offset >>> 0;
      if (!noAssert) checkOffset(offset, 4, this.length);
      return (this[offset] | this[offset + 1] << 8 | this[offset + 2] << 16) + this[offset + 3] * 16777216;
    };
    Buffer5.prototype.readUint32BE = Buffer5.prototype.readUInt32BE = function readUInt32BE(offset, noAssert) {
      offset = offset >>> 0;
      if (!noAssert) checkOffset(offset, 4, this.length);
      return this[offset] * 16777216 + (this[offset + 1] << 16 | this[offset + 2] << 8 | this[offset + 3]);
    };
    Buffer5.prototype.readBigUInt64LE = defineBigIntMethod(function readBigUInt64LE(offset) {
      offset = offset >>> 0;
      validateNumber(offset, "offset");
      const first = this[offset];
      const last = this[offset + 7];
      if (first === void 0 || last === void 0) {
        boundsError(offset, this.length - 8);
      }
      const lo = first + this[++offset] * 2 ** 8 + this[++offset] * 2 ** 16 + this[++offset] * 2 ** 24;
      const hi = this[++offset] + this[++offset] * 2 ** 8 + this[++offset] * 2 ** 16 + last * 2 ** 24;
      return BigInt(lo) + (BigInt(hi) << BigInt(32));
    });
    Buffer5.prototype.readBigUInt64BE = defineBigIntMethod(function readBigUInt64BE(offset) {
      offset = offset >>> 0;
      validateNumber(offset, "offset");
      const first = this[offset];
      const last = this[offset + 7];
      if (first === void 0 || last === void 0) {
        boundsError(offset, this.length - 8);
      }
      const hi = first * 2 ** 24 + this[++offset] * 2 ** 16 + this[++offset] * 2 ** 8 + this[++offset];
      const lo = this[++offset] * 2 ** 24 + this[++offset] * 2 ** 16 + this[++offset] * 2 ** 8 + last;
      return (BigInt(hi) << BigInt(32)) + BigInt(lo);
    });
    Buffer5.prototype.readIntLE = function readIntLE(offset, byteLength2, noAssert) {
      offset = offset >>> 0;
      byteLength2 = byteLength2 >>> 0;
      if (!noAssert) checkOffset(offset, byteLength2, this.length);
      let val = this[offset];
      let mul3 = 1;
      let i = 0;
      while (++i < byteLength2 && (mul3 *= 256)) {
        val += this[offset + i] * mul3;
      }
      mul3 *= 128;
      if (val >= mul3) val -= Math.pow(2, 8 * byteLength2);
      return val;
    };
    Buffer5.prototype.readIntBE = function readIntBE(offset, byteLength2, noAssert) {
      offset = offset >>> 0;
      byteLength2 = byteLength2 >>> 0;
      if (!noAssert) checkOffset(offset, byteLength2, this.length);
      let i = byteLength2;
      let mul3 = 1;
      let val = this[offset + --i];
      while (i > 0 && (mul3 *= 256)) {
        val += this[offset + --i] * mul3;
      }
      mul3 *= 128;
      if (val >= mul3) val -= Math.pow(2, 8 * byteLength2);
      return val;
    };
    Buffer5.prototype.readInt8 = function readInt8(offset, noAssert) {
      offset = offset >>> 0;
      if (!noAssert) checkOffset(offset, 1, this.length);
      if (!(this[offset] & 128)) return this[offset];
      return (255 - this[offset] + 1) * -1;
    };
    Buffer5.prototype.readInt16LE = function readInt16LE(offset, noAssert) {
      offset = offset >>> 0;
      if (!noAssert) checkOffset(offset, 2, this.length);
      const val = this[offset] | this[offset + 1] << 8;
      return val & 32768 ? val | 4294901760 : val;
    };
    Buffer5.prototype.readInt16BE = function readInt16BE(offset, noAssert) {
      offset = offset >>> 0;
      if (!noAssert) checkOffset(offset, 2, this.length);
      const val = this[offset + 1] | this[offset] << 8;
      return val & 32768 ? val | 4294901760 : val;
    };
    Buffer5.prototype.readInt32LE = function readInt32LE(offset, noAssert) {
      offset = offset >>> 0;
      if (!noAssert) checkOffset(offset, 4, this.length);
      return this[offset] | this[offset + 1] << 8 | this[offset + 2] << 16 | this[offset + 3] << 24;
    };
    Buffer5.prototype.readInt32BE = function readInt32BE(offset, noAssert) {
      offset = offset >>> 0;
      if (!noAssert) checkOffset(offset, 4, this.length);
      return this[offset] << 24 | this[offset + 1] << 16 | this[offset + 2] << 8 | this[offset + 3];
    };
    Buffer5.prototype.readBigInt64LE = defineBigIntMethod(function readBigInt64LE(offset) {
      offset = offset >>> 0;
      validateNumber(offset, "offset");
      const first = this[offset];
      const last = this[offset + 7];
      if (first === void 0 || last === void 0) {
        boundsError(offset, this.length - 8);
      }
      const val = this[offset + 4] + this[offset + 5] * 2 ** 8 + this[offset + 6] * 2 ** 16 + (last << 24);
      return (BigInt(val) << BigInt(32)) + BigInt(first + this[++offset] * 2 ** 8 + this[++offset] * 2 ** 16 + this[++offset] * 2 ** 24);
    });
    Buffer5.prototype.readBigInt64BE = defineBigIntMethod(function readBigInt64BE(offset) {
      offset = offset >>> 0;
      validateNumber(offset, "offset");
      const first = this[offset];
      const last = this[offset + 7];
      if (first === void 0 || last === void 0) {
        boundsError(offset, this.length - 8);
      }
      const val = (first << 24) + // Overflow
      this[++offset] * 2 ** 16 + this[++offset] * 2 ** 8 + this[++offset];
      return (BigInt(val) << BigInt(32)) + BigInt(this[++offset] * 2 ** 24 + this[++offset] * 2 ** 16 + this[++offset] * 2 ** 8 + last);
    });
    Buffer5.prototype.readFloatLE = function readFloatLE(offset, noAssert) {
      offset = offset >>> 0;
      if (!noAssert) checkOffset(offset, 4, this.length);
      return ieee754.read(this, offset, true, 23, 4);
    };
    Buffer5.prototype.readFloatBE = function readFloatBE(offset, noAssert) {
      offset = offset >>> 0;
      if (!noAssert) checkOffset(offset, 4, this.length);
      return ieee754.read(this, offset, false, 23, 4);
    };
    Buffer5.prototype.readDoubleLE = function readDoubleLE(offset, noAssert) {
      offset = offset >>> 0;
      if (!noAssert) checkOffset(offset, 8, this.length);
      return ieee754.read(this, offset, true, 52, 8);
    };
    Buffer5.prototype.readDoubleBE = function readDoubleBE(offset, noAssert) {
      offset = offset >>> 0;
      if (!noAssert) checkOffset(offset, 8, this.length);
      return ieee754.read(this, offset, false, 52, 8);
    };
    function checkInt(buf, value, offset, ext, max, min) {
      if (!Buffer5.isBuffer(buf)) throw new TypeError('"buffer" argument must be a Buffer instance');
      if (value > max || value < min) throw new RangeError('"value" argument is out of bounds');
      if (offset + ext > buf.length) throw new RangeError("Index out of range");
    }
    Buffer5.prototype.writeUintLE = Buffer5.prototype.writeUIntLE = function writeUIntLE(value, offset, byteLength2, noAssert) {
      value = +value;
      offset = offset >>> 0;
      byteLength2 = byteLength2 >>> 0;
      if (!noAssert) {
        const maxBytes = Math.pow(2, 8 * byteLength2) - 1;
        checkInt(this, value, offset, byteLength2, maxBytes, 0);
      }
      let mul3 = 1;
      let i = 0;
      this[offset] = value & 255;
      while (++i < byteLength2 && (mul3 *= 256)) {
        this[offset + i] = value / mul3 & 255;
      }
      return offset + byteLength2;
    };
    Buffer5.prototype.writeUintBE = Buffer5.prototype.writeUIntBE = function writeUIntBE(value, offset, byteLength2, noAssert) {
      value = +value;
      offset = offset >>> 0;
      byteLength2 = byteLength2 >>> 0;
      if (!noAssert) {
        const maxBytes = Math.pow(2, 8 * byteLength2) - 1;
        checkInt(this, value, offset, byteLength2, maxBytes, 0);
      }
      let i = byteLength2 - 1;
      let mul3 = 1;
      this[offset + i] = value & 255;
      while (--i >= 0 && (mul3 *= 256)) {
        this[offset + i] = value / mul3 & 255;
      }
      return offset + byteLength2;
    };
    Buffer5.prototype.writeUint8 = Buffer5.prototype.writeUInt8 = function writeUInt8(value, offset, noAssert) {
      value = +value;
      offset = offset >>> 0;
      if (!noAssert) checkInt(this, value, offset, 1, 255, 0);
      this[offset] = value & 255;
      return offset + 1;
    };
    Buffer5.prototype.writeUint16LE = Buffer5.prototype.writeUInt16LE = function writeUInt16LE(value, offset, noAssert) {
      value = +value;
      offset = offset >>> 0;
      if (!noAssert) checkInt(this, value, offset, 2, 65535, 0);
      this[offset] = value & 255;
      this[offset + 1] = value >>> 8;
      return offset + 2;
    };
    Buffer5.prototype.writeUint16BE = Buffer5.prototype.writeUInt16BE = function writeUInt16BE(value, offset, noAssert) {
      value = +value;
      offset = offset >>> 0;
      if (!noAssert) checkInt(this, value, offset, 2, 65535, 0);
      this[offset] = value >>> 8;
      this[offset + 1] = value & 255;
      return offset + 2;
    };
    Buffer5.prototype.writeUint32LE = Buffer5.prototype.writeUInt32LE = function writeUInt32LE(value, offset, noAssert) {
      value = +value;
      offset = offset >>> 0;
      if (!noAssert) checkInt(this, value, offset, 4, 4294967295, 0);
      this[offset + 3] = value >>> 24;
      this[offset + 2] = value >>> 16;
      this[offset + 1] = value >>> 8;
      this[offset] = value & 255;
      return offset + 4;
    };
    Buffer5.prototype.writeUint32BE = Buffer5.prototype.writeUInt32BE = function writeUInt32BE(value, offset, noAssert) {
      value = +value;
      offset = offset >>> 0;
      if (!noAssert) checkInt(this, value, offset, 4, 4294967295, 0);
      this[offset] = value >>> 24;
      this[offset + 1] = value >>> 16;
      this[offset + 2] = value >>> 8;
      this[offset + 3] = value & 255;
      return offset + 4;
    };
    function wrtBigUInt64LE(buf, value, offset, min, max) {
      checkIntBI(value, min, max, buf, offset, 7);
      let lo = Number(value & BigInt(4294967295));
      buf[offset++] = lo;
      lo = lo >> 8;
      buf[offset++] = lo;
      lo = lo >> 8;
      buf[offset++] = lo;
      lo = lo >> 8;
      buf[offset++] = lo;
      let hi = Number(value >> BigInt(32) & BigInt(4294967295));
      buf[offset++] = hi;
      hi = hi >> 8;
      buf[offset++] = hi;
      hi = hi >> 8;
      buf[offset++] = hi;
      hi = hi >> 8;
      buf[offset++] = hi;
      return offset;
    }
    function wrtBigUInt64BE(buf, value, offset, min, max) {
      checkIntBI(value, min, max, buf, offset, 7);
      let lo = Number(value & BigInt(4294967295));
      buf[offset + 7] = lo;
      lo = lo >> 8;
      buf[offset + 6] = lo;
      lo = lo >> 8;
      buf[offset + 5] = lo;
      lo = lo >> 8;
      buf[offset + 4] = lo;
      let hi = Number(value >> BigInt(32) & BigInt(4294967295));
      buf[offset + 3] = hi;
      hi = hi >> 8;
      buf[offset + 2] = hi;
      hi = hi >> 8;
      buf[offset + 1] = hi;
      hi = hi >> 8;
      buf[offset] = hi;
      return offset + 8;
    }
    Buffer5.prototype.writeBigUInt64LE = defineBigIntMethod(function writeBigUInt64LE(value, offset = 0) {
      return wrtBigUInt64LE(this, value, offset, BigInt(0), BigInt("0xffffffffffffffff"));
    });
    Buffer5.prototype.writeBigUInt64BE = defineBigIntMethod(function writeBigUInt64BE(value, offset = 0) {
      return wrtBigUInt64BE(this, value, offset, BigInt(0), BigInt("0xffffffffffffffff"));
    });
    Buffer5.prototype.writeIntLE = function writeIntLE(value, offset, byteLength2, noAssert) {
      value = +value;
      offset = offset >>> 0;
      if (!noAssert) {
        const limit = Math.pow(2, 8 * byteLength2 - 1);
        checkInt(this, value, offset, byteLength2, limit - 1, -limit);
      }
      let i = 0;
      let mul3 = 1;
      let sub = 0;
      this[offset] = value & 255;
      while (++i < byteLength2 && (mul3 *= 256)) {
        if (value < 0 && sub === 0 && this[offset + i - 1] !== 0) {
          sub = 1;
        }
        this[offset + i] = (value / mul3 >> 0) - sub & 255;
      }
      return offset + byteLength2;
    };
    Buffer5.prototype.writeIntBE = function writeIntBE(value, offset, byteLength2, noAssert) {
      value = +value;
      offset = offset >>> 0;
      if (!noAssert) {
        const limit = Math.pow(2, 8 * byteLength2 - 1);
        checkInt(this, value, offset, byteLength2, limit - 1, -limit);
      }
      let i = byteLength2 - 1;
      let mul3 = 1;
      let sub = 0;
      this[offset + i] = value & 255;
      while (--i >= 0 && (mul3 *= 256)) {
        if (value < 0 && sub === 0 && this[offset + i + 1] !== 0) {
          sub = 1;
        }
        this[offset + i] = (value / mul3 >> 0) - sub & 255;
      }
      return offset + byteLength2;
    };
    Buffer5.prototype.writeInt8 = function writeInt8(value, offset, noAssert) {
      value = +value;
      offset = offset >>> 0;
      if (!noAssert) checkInt(this, value, offset, 1, 127, -128);
      if (value < 0) value = 255 + value + 1;
      this[offset] = value & 255;
      return offset + 1;
    };
    Buffer5.prototype.writeInt16LE = function writeInt16LE(value, offset, noAssert) {
      value = +value;
      offset = offset >>> 0;
      if (!noAssert) checkInt(this, value, offset, 2, 32767, -32768);
      this[offset] = value & 255;
      this[offset + 1] = value >>> 8;
      return offset + 2;
    };
    Buffer5.prototype.writeInt16BE = function writeInt16BE(value, offset, noAssert) {
      value = +value;
      offset = offset >>> 0;
      if (!noAssert) checkInt(this, value, offset, 2, 32767, -32768);
      this[offset] = value >>> 8;
      this[offset + 1] = value & 255;
      return offset + 2;
    };
    Buffer5.prototype.writeInt32LE = function writeInt32LE(value, offset, noAssert) {
      value = +value;
      offset = offset >>> 0;
      if (!noAssert) checkInt(this, value, offset, 4, 2147483647, -2147483648);
      this[offset] = value & 255;
      this[offset + 1] = value >>> 8;
      this[offset + 2] = value >>> 16;
      this[offset + 3] = value >>> 24;
      return offset + 4;
    };
    Buffer5.prototype.writeInt32BE = function writeInt32BE(value, offset, noAssert) {
      value = +value;
      offset = offset >>> 0;
      if (!noAssert) checkInt(this, value, offset, 4, 2147483647, -2147483648);
      if (value < 0) value = 4294967295 + value + 1;
      this[offset] = value >>> 24;
      this[offset + 1] = value >>> 16;
      this[offset + 2] = value >>> 8;
      this[offset + 3] = value & 255;
      return offset + 4;
    };
    Buffer5.prototype.writeBigInt64LE = defineBigIntMethod(function writeBigInt64LE(value, offset = 0) {
      return wrtBigUInt64LE(this, value, offset, -BigInt("0x8000000000000000"), BigInt("0x7fffffffffffffff"));
    });
    Buffer5.prototype.writeBigInt64BE = defineBigIntMethod(function writeBigInt64BE(value, offset = 0) {
      return wrtBigUInt64BE(this, value, offset, -BigInt("0x8000000000000000"), BigInt("0x7fffffffffffffff"));
    });
    function checkIEEE754(buf, value, offset, ext, max, min) {
      if (offset + ext > buf.length) throw new RangeError("Index out of range");
      if (offset < 0) throw new RangeError("Index out of range");
    }
    function writeFloat(buf, value, offset, littleEndian, noAssert) {
      value = +value;
      offset = offset >>> 0;
      if (!noAssert) {
        checkIEEE754(buf, value, offset, 4, 34028234663852886e22, -34028234663852886e22);
      }
      ieee754.write(buf, value, offset, littleEndian, 23, 4);
      return offset + 4;
    }
    Buffer5.prototype.writeFloatLE = function writeFloatLE(value, offset, noAssert) {
      return writeFloat(this, value, offset, true, noAssert);
    };
    Buffer5.prototype.writeFloatBE = function writeFloatBE(value, offset, noAssert) {
      return writeFloat(this, value, offset, false, noAssert);
    };
    function writeDouble(buf, value, offset, littleEndian, noAssert) {
      value = +value;
      offset = offset >>> 0;
      if (!noAssert) {
        checkIEEE754(buf, value, offset, 8, 17976931348623157e292, -17976931348623157e292);
      }
      ieee754.write(buf, value, offset, littleEndian, 52, 8);
      return offset + 8;
    }
    Buffer5.prototype.writeDoubleLE = function writeDoubleLE(value, offset, noAssert) {
      return writeDouble(this, value, offset, true, noAssert);
    };
    Buffer5.prototype.writeDoubleBE = function writeDoubleBE(value, offset, noAssert) {
      return writeDouble(this, value, offset, false, noAssert);
    };
    Buffer5.prototype.copy = function copy2(target, targetStart, start, end) {
      if (!Buffer5.isBuffer(target)) throw new TypeError("argument should be a Buffer");
      if (!start) start = 0;
      if (!end && end !== 0) end = this.length;
      if (targetStart >= target.length) targetStart = target.length;
      if (!targetStart) targetStart = 0;
      if (end > 0 && end < start) end = start;
      if (end === start) return 0;
      if (target.length === 0 || this.length === 0) return 0;
      if (targetStart < 0) {
        throw new RangeError("targetStart out of bounds");
      }
      if (start < 0 || start >= this.length) throw new RangeError("Index out of range");
      if (end < 0) throw new RangeError("sourceEnd out of bounds");
      if (end > this.length) end = this.length;
      if (target.length - targetStart < end - start) {
        end = target.length - targetStart + start;
      }
      const len = end - start;
      if (this === target && typeof Uint8Array.prototype.copyWithin === "function") {
        this.copyWithin(targetStart, start, end);
      } else {
        Uint8Array.prototype.set.call(
          target,
          this.subarray(start, end),
          targetStart
        );
      }
      return len;
    };
    Buffer5.prototype.fill = function fill(val, start, end, encoding) {
      if (typeof val === "string") {
        if (typeof start === "string") {
          encoding = start;
          start = 0;
          end = this.length;
        } else if (typeof end === "string") {
          encoding = end;
          end = this.length;
        }
        if (encoding !== void 0 && typeof encoding !== "string") {
          throw new TypeError("encoding must be a string");
        }
        if (typeof encoding === "string" && !Buffer5.isEncoding(encoding)) {
          throw new TypeError("Unknown encoding: " + encoding);
        }
        if (val.length === 1) {
          const code = val.charCodeAt(0);
          if (encoding === "utf8" && code < 128 || encoding === "latin1") {
            val = code;
          }
        }
      } else if (typeof val === "number") {
        val = val & 255;
      } else if (typeof val === "boolean") {
        val = Number(val);
      }
      if (start < 0 || this.length < start || this.length < end) {
        throw new RangeError("Out of range index");
      }
      if (end <= start) {
        return this;
      }
      start = start >>> 0;
      end = end === void 0 ? this.length : end >>> 0;
      if (!val) val = 0;
      let i;
      if (typeof val === "number") {
        for (i = start; i < end; ++i) {
          this[i] = val;
        }
      } else {
        const bytes = Buffer5.isBuffer(val) ? val : Buffer5.from(val, encoding);
        const len = bytes.length;
        if (len === 0) {
          throw new TypeError('The value "' + val + '" is invalid for argument "value"');
        }
        for (i = 0; i < end - start; ++i) {
          this[i + start] = bytes[i % len];
        }
      }
      return this;
    };
    var errors = {};
    function E(sym, getMessage, Base) {
      errors[sym] = class NodeError extends Base {
        constructor() {
          super();
          Object.defineProperty(this, "message", {
            value: getMessage.apply(this, arguments),
            writable: true,
            configurable: true
          });
          this.name = `${this.name} [${sym}]`;
          this.stack;
          delete this.name;
        }
        get code() {
          return sym;
        }
        set code(value) {
          Object.defineProperty(this, "code", {
            configurable: true,
            enumerable: true,
            value,
            writable: true
          });
        }
        toString() {
          return `${this.name} [${sym}]: ${this.message}`;
        }
      };
    }
    E(
      "ERR_BUFFER_OUT_OF_BOUNDS",
      function(name) {
        if (name) {
          return `${name} is outside of buffer bounds`;
        }
        return "Attempt to access memory outside buffer bounds";
      },
      RangeError
    );
    E(
      "ERR_INVALID_ARG_TYPE",
      function(name, actual) {
        return `The "${name}" argument must be of type number. Received type ${typeof actual}`;
      },
      TypeError
    );
    E(
      "ERR_OUT_OF_RANGE",
      function(str, range, input) {
        let msg = `The value of "${str}" is out of range.`;
        let received = input;
        if (Number.isInteger(input) && Math.abs(input) > 2 ** 32) {
          received = addNumericalSeparator(String(input));
        } else if (typeof input === "bigint") {
          received = String(input);
          if (input > BigInt(2) ** BigInt(32) || input < -(BigInt(2) ** BigInt(32))) {
            received = addNumericalSeparator(received);
          }
          received += "n";
        }
        msg += ` It must be ${range}. Received ${received}`;
        return msg;
      },
      RangeError
    );
    function addNumericalSeparator(val) {
      let res = "";
      let i = val.length;
      const start = val[0] === "-" ? 1 : 0;
      for (; i >= start + 4; i -= 3) {
        res = `_${val.slice(i - 3, i)}${res}`;
      }
      return `${val.slice(0, i)}${res}`;
    }
    function checkBounds(buf, offset, byteLength2) {
      validateNumber(offset, "offset");
      if (buf[offset] === void 0 || buf[offset + byteLength2] === void 0) {
        boundsError(offset, buf.length - (byteLength2 + 1));
      }
    }
    function checkIntBI(value, min, max, buf, offset, byteLength2) {
      if (value > max || value < min) {
        const n = typeof min === "bigint" ? "n" : "";
        let range;
        if (byteLength2 > 3) {
          if (min === 0 || min === BigInt(0)) {
            range = `>= 0${n} and < 2${n} ** ${(byteLength2 + 1) * 8}${n}`;
          } else {
            range = `>= -(2${n} ** ${(byteLength2 + 1) * 8 - 1}${n}) and < 2 ** ${(byteLength2 + 1) * 8 - 1}${n}`;
          }
        } else {
          range = `>= ${min}${n} and <= ${max}${n}`;
        }
        throw new errors.ERR_OUT_OF_RANGE("value", range, value);
      }
      checkBounds(buf, offset, byteLength2);
    }
    function validateNumber(value, name) {
      if (typeof value !== "number") {
        throw new errors.ERR_INVALID_ARG_TYPE(name, "number", value);
      }
    }
    function boundsError(value, length, type) {
      if (Math.floor(value) !== value) {
        validateNumber(value, type);
        throw new errors.ERR_OUT_OF_RANGE(type || "offset", "an integer", value);
      }
      if (length < 0) {
        throw new errors.ERR_BUFFER_OUT_OF_BOUNDS();
      }
      throw new errors.ERR_OUT_OF_RANGE(
        type || "offset",
        `>= ${type ? 1 : 0} and <= ${length}`,
        value
      );
    }
    var INVALID_BASE64_RE = /[^+/0-9A-Za-z-_]/g;
    function base64clean(str) {
      str = str.split("=")[0];
      str = str.trim().replace(INVALID_BASE64_RE, "");
      if (str.length < 2) return "";
      while (str.length % 4 !== 0) {
        str = str + "=";
      }
      return str;
    }
    function utf8ToBytes2(string, units) {
      units = units || Infinity;
      let codePoint;
      const length = string.length;
      let leadSurrogate = null;
      const bytes = [];
      for (let i = 0; i < length; ++i) {
        codePoint = string.charCodeAt(i);
        if (codePoint > 55295 && codePoint < 57344) {
          if (!leadSurrogate) {
            if (codePoint > 56319) {
              if ((units -= 3) > -1) bytes.push(239, 191, 189);
              continue;
            } else if (i + 1 === length) {
              if ((units -= 3) > -1) bytes.push(239, 191, 189);
              continue;
            }
            leadSurrogate = codePoint;
            continue;
          }
          if (codePoint < 56320) {
            if ((units -= 3) > -1) bytes.push(239, 191, 189);
            leadSurrogate = codePoint;
            continue;
          }
          codePoint = (leadSurrogate - 55296 << 10 | codePoint - 56320) + 65536;
        } else if (leadSurrogate) {
          if ((units -= 3) > -1) bytes.push(239, 191, 189);
        }
        leadSurrogate = null;
        if (codePoint < 128) {
          if ((units -= 1) < 0) break;
          bytes.push(codePoint);
        } else if (codePoint < 2048) {
          if ((units -= 2) < 0) break;
          bytes.push(
            codePoint >> 6 | 192,
            codePoint & 63 | 128
          );
        } else if (codePoint < 65536) {
          if ((units -= 3) < 0) break;
          bytes.push(
            codePoint >> 12 | 224,
            codePoint >> 6 & 63 | 128,
            codePoint & 63 | 128
          );
        } else if (codePoint < 1114112) {
          if ((units -= 4) < 0) break;
          bytes.push(
            codePoint >> 18 | 240,
            codePoint >> 12 & 63 | 128,
            codePoint >> 6 & 63 | 128,
            codePoint & 63 | 128
          );
        } else {
          throw new Error("Invalid code point");
        }
      }
      return bytes;
    }
    function asciiToBytes(str) {
      const byteArray = [];
      for (let i = 0; i < str.length; ++i) {
        byteArray.push(str.charCodeAt(i) & 255);
      }
      return byteArray;
    }
    function utf16leToBytes(str, units) {
      let c, hi, lo;
      const byteArray = [];
      for (let i = 0; i < str.length; ++i) {
        if ((units -= 2) < 0) break;
        c = str.charCodeAt(i);
        hi = c >> 8;
        lo = c % 256;
        byteArray.push(lo);
        byteArray.push(hi);
      }
      return byteArray;
    }
    function base64ToBytes(str) {
      return base64.toByteArray(base64clean(str));
    }
    function blitBuffer(src, dst, offset, length) {
      let i;
      for (i = 0; i < length; ++i) {
        if (i + offset >= dst.length || i >= src.length) break;
        dst[i + offset] = src[i];
      }
      return i;
    }
    function isInstance(obj, type) {
      return obj instanceof type || obj != null && obj.constructor != null && obj.constructor.name != null && obj.constructor.name === type.name;
    }
    function numberIsNaN(obj) {
      return obj !== obj;
    }
    var hexSliceLookupTable = (function() {
      const alphabet2 = "0123456789abcdef";
      const table = new Array(256);
      for (let i = 0; i < 16; ++i) {
        const i16 = i * 16;
        for (let j = 0; j < 16; ++j) {
          table[i16 + j] = alphabet2[i] + alphabet2[j];
        }
      }
      return table;
    })();
    function defineBigIntMethod(fn) {
      return typeof BigInt === "undefined" ? BufferBigIntNotDefined : fn;
    }
    function BufferBigIntNotDefined() {
      throw new Error("BigInt not supported");
    }
  }
});

// node_modules/process/browser.js
var require_browser = __commonJS({
  "node_modules/process/browser.js"(exports, module2) {
    init_shim();
    var process3 = module2.exports = {};
    var cachedSetTimeout;
    var cachedClearTimeout;
    function defaultSetTimout() {
      throw new Error("setTimeout has not been defined");
    }
    function defaultClearTimeout() {
      throw new Error("clearTimeout has not been defined");
    }
    (function() {
      try {
        if (typeof setTimeout === "function") {
          cachedSetTimeout = setTimeout;
        } else {
          cachedSetTimeout = defaultSetTimout;
        }
      } catch (e) {
        cachedSetTimeout = defaultSetTimout;
      }
      try {
        if (typeof clearTimeout === "function") {
          cachedClearTimeout = clearTimeout;
        } else {
          cachedClearTimeout = defaultClearTimeout;
        }
      } catch (e) {
        cachedClearTimeout = defaultClearTimeout;
      }
    })();
    function runTimeout(fun) {
      if (cachedSetTimeout === setTimeout) {
        return setTimeout(fun, 0);
      }
      if ((cachedSetTimeout === defaultSetTimout || !cachedSetTimeout) && setTimeout) {
        cachedSetTimeout = setTimeout;
        return setTimeout(fun, 0);
      }
      try {
        return cachedSetTimeout(fun, 0);
      } catch (e) {
        try {
          return cachedSetTimeout.call(null, fun, 0);
        } catch (e2) {
          return cachedSetTimeout.call(this, fun, 0);
        }
      }
    }
    function runClearTimeout(marker) {
      if (cachedClearTimeout === clearTimeout) {
        return clearTimeout(marker);
      }
      if ((cachedClearTimeout === defaultClearTimeout || !cachedClearTimeout) && clearTimeout) {
        cachedClearTimeout = clearTimeout;
        return clearTimeout(marker);
      }
      try {
        return cachedClearTimeout(marker);
      } catch (e) {
        try {
          return cachedClearTimeout.call(null, marker);
        } catch (e2) {
          return cachedClearTimeout.call(this, marker);
        }
      }
    }
    var queue = [];
    var draining = false;
    var currentQueue;
    var queueIndex = -1;
    function cleanUpNextTick() {
      if (!draining || !currentQueue) {
        return;
      }
      draining = false;
      if (currentQueue.length) {
        queue = currentQueue.concat(queue);
      } else {
        queueIndex = -1;
      }
      if (queue.length) {
        drainQueue();
      }
    }
    function drainQueue() {
      if (draining) {
        return;
      }
      var timeout = runTimeout(cleanUpNextTick);
      draining = true;
      var len = queue.length;
      while (len) {
        currentQueue = queue;
        queue = [];
        while (++queueIndex < len) {
          if (currentQueue) {
            currentQueue[queueIndex].run();
          }
        }
        queueIndex = -1;
        len = queue.length;
      }
      currentQueue = null;
      draining = false;
      runClearTimeout(timeout);
    }
    process3.nextTick = function(fun) {
      var args = new Array(arguments.length - 1);
      if (arguments.length > 1) {
        for (var i = 1; i < arguments.length; i++) {
          args[i - 1] = arguments[i];
        }
      }
      queue.push(new Item(fun, args));
      if (queue.length === 1 && !draining) {
        runTimeout(drainQueue);
      }
    };
    function Item(fun, array) {
      this.fun = fun;
      this.array = array;
    }
    Item.prototype.run = function() {
      this.fun.apply(null, this.array);
    };
    process3.title = "browser";
    process3.browser = true;
    process3.env = {};
    process3.argv = [];
    process3.version = "";
    process3.versions = {};
    function noop() {
    }
    process3.on = noop;
    process3.addListener = noop;
    process3.once = noop;
    process3.off = noop;
    process3.removeListener = noop;
    process3.removeAllListeners = noop;
    process3.emit = noop;
    process3.prependListener = noop;
    process3.prependOnceListener = noop;
    process3.listeners = function(name) {
      return [];
    };
    process3.binding = function(name) {
      throw new Error("process.binding is not supported");
    };
    process3.cwd = function() {
      return "/";
    };
    process3.chdir = function(dir) {
      throw new Error("process.chdir is not supported");
    };
    process3.umask = function() {
      return 0;
    };
  }
});

// shim.js
var import_buffer, import_process;
var init_shim = __esm({
  "shim.js"() {
    "use strict";
    import_buffer = __toESM(require_buffer());
    import_process = __toESM(require_browser());
    globalThis.Buffer ??= import_buffer.Buffer;
    globalThis.process ??= import_process.default;
  }
});

// ../node_modules/@midnightntwrk/midnight-js-protocol/dist/errors.js
var PROTOCOL_ERROR_CODES, MIDNIGHT_JS_ERROR_CATEGORIES, MidnightJsError, USAGE, ENVIRONMENT, REJECTED, INTEGRITY, INTERNAL, PROTOCOL_ERROR_CATEGORIES, COMMON_ERROR_CODES, COMMON_ERROR_CATEGORIES, InvalidArgumentError, ConfigurationError, EnvironmentUnsupportedError, InvariantViolationError, CATEGORY_VALUES;
var init_errors = __esm({
  "../node_modules/@midnightntwrk/midnight-js-protocol/dist/errors.js"() {
    init_shim();
    PROTOCOL_ERROR_CODES = Object.freeze({
      UNKNOWN_PROTOCOL_VERSION_READ: "MIDNIGHT_JS_P_UNKNOWN_PROTOCOL_VERSION_READ",
      UNKNOWN_PROTOCOL_VERSION_CONSTRUCT: "MIDNIGHT_JS_P_UNKNOWN_PROTOCOL_VERSION_CONSTRUCT",
      LEDGER8_RUNTIME_MISSING: "MIDNIGHT_JS_P_LEDGER8_RUNTIME_MISSING",
      STATE_CONVERSION_FAILED: "MIDNIGHT_JS_P_STATE_CONVERSION_FAILED",
      COMPOSE_FAILED: "MIDNIGHT_JS_P_COMPOSE_FAILED",
      COMPOSE_OPTION_INVALID: "MIDNIGHT_JS_P_COMPOSE_OPTION_INVALID",
      STATE_DECODE_FAILED: "MIDNIGHT_JS_P_STATE_DECODE_FAILED",
      STATE_INCONSISTENT: "MIDNIGHT_JS_P_STATE_INCONSISTENT",
      UNKNOWN_LEDGER_ERA: "MIDNIGHT_JS_P_UNKNOWN_LEDGER_ERA",
      LEDGER8_RUNTIME_INVALID: "MIDNIGHT_JS_P_LEDGER8_RUNTIME_INVALID",
      PAYLOAD_NOT_A_TRANSACTION: "MIDNIGHT_JS_P_PAYLOAD_NOT_A_TRANSACTION",
      CONTRACT_EXECUTION_FAILED: "MIDNIGHT_JS_P_CONTRACT_EXECUTION_FAILED",
      MAINTENANCE_AUTHORITY_MISMATCH: "MIDNIGHT_JS_P_MAINTENANCE_AUTHORITY_MISMATCH"
    });
    MIDNIGHT_JS_ERROR_CATEGORIES = Object.freeze({
      USAGE: "USAGE",
      ENVIRONMENT: "ENVIRONMENT",
      TRANSIENT: "TRANSIENT",
      REJECTED: "REJECTED",
      UNCERTAIN: "UNCERTAIN",
      INTEGRITY: "INTEGRITY",
      INTERNAL: "INTERNAL"
    });
    MidnightJsError = class extends Error {
    };
    ({ USAGE, ENVIRONMENT, REJECTED, INTEGRITY, INTERNAL } = MIDNIGHT_JS_ERROR_CATEGORIES);
    PROTOCOL_ERROR_CATEGORIES = Object.freeze({
      [PROTOCOL_ERROR_CODES.UNKNOWN_PROTOCOL_VERSION_READ]: ENVIRONMENT,
      [PROTOCOL_ERROR_CODES.UNKNOWN_PROTOCOL_VERSION_CONSTRUCT]: ENVIRONMENT,
      [PROTOCOL_ERROR_CODES.LEDGER8_RUNTIME_MISSING]: ENVIRONMENT,
      [PROTOCOL_ERROR_CODES.STATE_CONVERSION_FAILED]: INTEGRITY,
      [PROTOCOL_ERROR_CODES.COMPOSE_FAILED]: USAGE,
      [PROTOCOL_ERROR_CODES.COMPOSE_OPTION_INVALID]: USAGE,
      [PROTOCOL_ERROR_CODES.STATE_DECODE_FAILED]: INTEGRITY,
      [PROTOCOL_ERROR_CODES.STATE_INCONSISTENT]: INTEGRITY,
      [PROTOCOL_ERROR_CODES.UNKNOWN_LEDGER_ERA]: ENVIRONMENT,
      [PROTOCOL_ERROR_CODES.LEDGER8_RUNTIME_INVALID]: ENVIRONMENT,
      [PROTOCOL_ERROR_CODES.PAYLOAD_NOT_A_TRANSACTION]: USAGE,
      [PROTOCOL_ERROR_CODES.CONTRACT_EXECUTION_FAILED]: REJECTED,
      [PROTOCOL_ERROR_CODES.MAINTENANCE_AUTHORITY_MISMATCH]: USAGE
    });
    COMMON_ERROR_CODES = Object.freeze({
      INVALID_ARGUMENT: "MIDNIGHT_JS_G_INVALID_ARGUMENT",
      CONFIGURATION_MISSING: "MIDNIGHT_JS_G_CONFIGURATION_MISSING",
      ENVIRONMENT_UNSUPPORTED: "MIDNIGHT_JS_G_ENVIRONMENT_UNSUPPORTED",
      INVARIANT_VIOLATED: "MIDNIGHT_JS_G_INVARIANT_VIOLATED"
    });
    COMMON_ERROR_CATEGORIES = Object.freeze({
      [COMMON_ERROR_CODES.INVALID_ARGUMENT]: USAGE,
      [COMMON_ERROR_CODES.CONFIGURATION_MISSING]: USAGE,
      [COMMON_ERROR_CODES.ENVIRONMENT_UNSUPPORTED]: ENVIRONMENT,
      [COMMON_ERROR_CODES.INVARIANT_VIOLATED]: INTERNAL
    });
    InvalidArgumentError = class extends MidnightJsError {
      code = COMMON_ERROR_CODES.INVALID_ARGUMENT;
      category = COMMON_ERROR_CATEGORIES[COMMON_ERROR_CODES.INVALID_ARGUMENT];
      constructor(message, options) {
        super(message, options);
        this.name = "InvalidArgumentError";
      }
    };
    ConfigurationError = class extends MidnightJsError {
      code = COMMON_ERROR_CODES.CONFIGURATION_MISSING;
      category = COMMON_ERROR_CATEGORIES[COMMON_ERROR_CODES.CONFIGURATION_MISSING];
      constructor(message, options) {
        super(message, options);
        this.name = "ConfigurationError";
      }
    };
    EnvironmentUnsupportedError = class extends MidnightJsError {
      code = COMMON_ERROR_CODES.ENVIRONMENT_UNSUPPORTED;
      category = COMMON_ERROR_CATEGORIES[COMMON_ERROR_CODES.ENVIRONMENT_UNSUPPORTED];
      constructor(message, options) {
        super(message, options);
        this.name = "EnvironmentUnsupportedError";
      }
    };
    InvariantViolationError = class extends MidnightJsError {
      code = COMMON_ERROR_CODES.INVARIANT_VIOLATED;
      category = COMMON_ERROR_CATEGORIES[COMMON_ERROR_CODES.INVARIANT_VIOLATED];
      constructor(message, options) {
        super(message, options);
        this.name = "InvariantViolationError";
      }
    };
    CATEGORY_VALUES = new Set(Object.values(MIDNIGHT_JS_ERROR_CATEGORIES));
  }
});

// ../node_modules/@noble/hashes/utils.js
function isBytes(a) {
  return a instanceof Uint8Array || ArrayBuffer.isView(a) && a.constructor.name === "Uint8Array" && "BYTES_PER_ELEMENT" in a && a.BYTES_PER_ELEMENT === 1;
}
function anumber(n, title = "") {
  if (typeof n !== "number")
    throw new TypeError(atitle(title) + "expected number, got " + typeof n);
  if (!Number.isSafeInteger(n) || n < 0)
    throw new RangeError(atitle(title) + "expected integer >= 0, got " + n);
  return n;
}
function _checkOutputLength(length, title = "outputLen") {
  anumber(length, title);
  if (length >= 2 ** 29)
    throw new RangeError(atitle(title) + "expected fewer than 2^29 bytes");
  return length;
}
function abool(value, title = "") {
  if (typeof value !== "boolean")
    throw new TypeError(atitle(title) + "expected boolean, got type=" + typeof value);
  return value;
}
function abytes(value, length, title = "") {
  if (isBytes(value) && (length === void 0 || value.length === length))
    return value;
  if (length !== void 0)
    anumber(length, "length");
  const bytes = isBytes(value);
  const ofLen = length !== void 0 ? ` of length ${length}` : "";
  const got = bytes ? `length=${value.length}` : `type=${typeof value}`;
  const message = atitle(title) + "expected Uint8Array" + ofLen + ", got " + got;
  if (!bytes)
    throw new TypeError(message);
  throw new RangeError(message);
}
function ahash(h) {
  if (typeof h !== "function" || typeof h.create !== "function")
    throw new TypeError("expected hash wrapped by utils.createHasher");
  if (Object.prototype.hasOwnProperty.call(h, "tupleMode") && h.tupleMode)
    throw new TypeError("expected a byte-stream hash");
  anumber(h.outputLen);
  anumber(h.blockLen);
  if (h.outputLen < 1 || h.blockLen < 1)
    throw new Error("hash blockLen / outputLen must be >= 1");
}
function aexists(instance, checkFinished = true) {
  if (checkFinished !== true && checkFinished !== false)
    throw new TypeError('"checkFinished" expected boolean, got type=' + typeof checkFinished);
  if (instance.destroyed)
    throw new Error("hash was destroyed");
  if (checkFinished && instance.finished)
    throw new Error("digest() was already called");
}
function aoutput(out, instance) {
  abytes(out, void 0, "output");
  const min = instance.outputLen;
  if (!(out.length >= min)) {
    throw new RangeError('"output" expected length >= ' + min);
  }
}
function clean(...arrays) {
  for (let i = 0; i < arrays.length; i++) {
    arrays[i].fill(0);
  }
}
function createView(arr) {
  return new DataView(arr.buffer, arr.byteOffset, arr.byteLength);
}
function bytesToHex(bytes) {
  abytes(bytes);
  if (hasHexBuiltin)
    return bytes.toHex();
  const batch = [];
  let hex = "";
  for (const byte of bytes) {
    batch.push(hexes[byte]);
    if (batch.length === 4096) {
      hex += batch.join("");
      batch.length = 0;
    }
  }
  return hex + batch.join("");
}
function utf8ToBytes(str) {
  if (typeof str !== "string")
    throw new TypeError("string expected");
  const encoded = new TextEncoder().encode(str);
  try {
    return new Uint8Array(encoded);
  } finally {
    clean(encoded);
  }
}
function kdfInputToBytes(data, errorTitle = "") {
  if (typeof data === "string")
    return utf8ToBytes(data);
  return abytes(data, void 0, errorTitle);
}
function checkOpts(defaults, opts, title = "opts", keys = []) {
  aopts(defaults, "defaults");
  if (opts !== void 0)
    aopts(opts, title);
  const merged = Object.assign(/* @__PURE__ */ Object.create(null), defaults, opts);
  if (opts === void 0)
    return merged;
  const proto = Object.getPrototypeOf(opts);
  if ((proto === Object.prototype || proto === null) && Object.getOwnPropertyNames(opts).length === Object.keys(opts).length)
    return merged;
  for (const k of keys.concat(Object.keys(defaults))) {
    if (hasOwn(opts, k)) {
      if (!Object.prototype.propertyIsEnumerable.call(opts, k))
        merged[k] = opts[k];
    } else if (k in opts) {
      for (let p = proto; p !== null; p = Object.getPrototypeOf(p)) {
        if (!hasOwn(p, k))
          continue;
        if (p === Object.prototype)
          break;
        throw new TypeError(`"${k}" option must be an own property`);
      }
    }
  }
  return merged;
}
function _hashOnce(hash, message) {
  try {
    _checkOutputLength(hash.outputLen);
    return hash.update(message).digest();
  } catch (error) {
    hash.destroy();
    throw error;
  }
}
function _digestOutput(hash) {
  let out;
  try {
    out = new Uint8Array(_checkOutputLength(hash.outputLen));
    hash.digestInto(out);
    return out;
  } catch (error) {
    if (out)
      clean(out);
    hash.destroy();
    throw error;
  }
}
function _wrapShortHash(stateful, maxLen, direct, onlyDefaultOpts = false) {
  const U8_PROTOTYPE = Uint8Array.prototype;
  const GET_PROTOTYPE = Object.getPrototypeOf;
  const IS_VIEW = ArrayBuffer.isView;
  const HAS_OWN = Object.prototype.hasOwnProperty;
  const GET_TAG = Object.getOwnPropertyDescriptor(GET_PROTOTYPE(U8_PROTOTYPE), Symbol.toStringTag).get;
  const oneShot = (msg, opts) => (
    // These intrinsic checks cannot invoke input-controlled code: Proxies fail isView before
    // getPrototypeOf, while subclasses, Buffer, cross-realm views, and forged metadata stay on the
    // stateful path. Passing all checks guarantees a plain Uint8Array, so abytes(msg) is skipped.
    onlyDefaultOpts && opts !== void 0 || !IS_VIEW(msg) || GET_PROTOTYPE(msg) !== U8_PROTOTYPE || GET_TAG.call(msg) !== "Uint8Array" || HAS_OWN.call(msg, "length") || HAS_OWN.call(msg, "buffer") || HAS_OWN.call(msg, "byteOffset") || HAS_OWN.call(msg, "byteLength") || msg.length > maxLen ? stateful(msg, opts) : direct(msg, msg.length)
  );
  return Object.freeze(Object.assign(oneShot, stateful));
}
function _initHasher(hashC, hashCons, info) {
  const tmp = hashCons(void 0);
  hashC.outputLen = tmp.outputLen;
  hashC.blockLen = tmp.blockLen;
  hashC.canXOF = tmp.canXOF;
  hashC.create = (opts) => hashCons(opts);
  if (info)
    Object.assign(hashC, info);
  return Object.freeze(hashC);
}
function _createHasher(hashCons, info) {
  const hashC = (msg, opts) => {
    const h = hashCons(opts);
    try {
      return h.update(msg).digest();
    } catch (error) {
      h.destroy();
      throw error;
    }
  };
  return _initHasher(hashC, hashCons, info);
}
function randomBytes(bytesLength = 32) {
  anumber(bytesLength, "bytesLength");
  const cr = typeof globalThis === "object" ? globalThis.crypto : null;
  if (typeof cr?.getRandomValues !== "function")
    throw new Error("crypto.getRandomValues must be defined");
  if (bytesLength > 65536)
    throw new RangeError(`"bytesLength" expected <= 65536, got ${bytesLength}`);
  return cr.getRandomValues(new Uint8Array(bytesLength));
}
var atitle, hasOwn, aobject, aopts, hasHexBuiltin, hexes, oidNist;
var init_utils = __esm({
  "../node_modules/@noble/hashes/utils.js"() {
    init_shim();
    atitle = (title) => title ? `"${title}" ` : "";
    hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
    aobject = (value, label) => {
      if (value === null || typeof value !== "object" || Array.isArray(value) || Object.prototype.toString.call(value) !== "[object Object]")
        throw new TypeError(atitle(label === "object" ? "" : label) + "expected object, got type=" + typeof value);
    };
    aopts = (value, label) => {
      aobject(value, label);
      if (ArrayBuffer.isView(value))
        throw new TypeError(`"${label}" expected object, got ArrayBuffer view`);
      if (hasOwn(value, "__proto__"))
        throw new TypeError(`"${label}.__proto__" is not allowed`);
    };
    hasHexBuiltin = /* @__PURE__ */ (() => (
      // @ts-ignore
      typeof Uint8Array.from([]).toHex === "function" && typeof Uint8Array.fromHex === "function"
    ))();
    hexes = /* @__PURE__ */ Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, "0"));
    oidNist = (suffix) => ({
      // Current NIST hashAlgs suffixes used here fit in one DER subidentifier octet.
      // Larger suffix values would need base-128 OID encoding and a different length byte.
      oid: Uint8Array.from([6, 9, 96, 134, 72, 1, 101, 3, 4, 2, suffix])
    });
  }
});

// ../node_modules/@noble/hashes/_u64.js
function setU64FromNum(view, byteOffset, n, isLE2) {
  const h = fromNumH(n);
  const l = fromNumL(n);
  view.setUint32(byteOffset, isLE2 ? l : h, isLE2);
  view.setUint32(byteOffset + 4, isLE2 ? h : l, isLE2);
}
var fromNumH, fromNumL;
var init_u64 = __esm({
  "../node_modules/@noble/hashes/_u64.js"() {
    init_shim();
    fromNumH = (n) => n / 2 ** 32 | 0;
    fromNumL = (n) => n >>> 0;
  }
});

// ../node_modules/@noble/hashes/_md.js
function _primeRoots(out, fn, check) {
  let h = 0;
  for (let p = 2, i = 0; i < out.length; p++) {
    let d = 2;
    while (p % d)
      d++;
    if (d === p) {
      const w = fn(p) % 1 * 2 ** 32 | 0;
      out[i++] = w;
      h = (h << 5) - h + w | 0;
    }
  }
  if (h !== check)
    throw new Error("invalid SHA2 constants");
  return out;
}
var HashMD, SHA256_IV;
var init_md = __esm({
  "../node_modules/@noble/hashes/_md.js"() {
    init_shim();
    init_u64();
    init_utils();
    HashMD = class {
      blockLen;
      outputLen;
      canXOF = false;
      padOffset;
      isLE;
      // For partial updates less than block size
      buffer;
      view;
      finished = false;
      length = 0;
      pos = 0;
      destroyed = false;
      constructor(blockLen, outputLen, padOffset, isLE2) {
        anumber(blockLen, "blockLen");
        anumber(outputLen, "outputLen");
        anumber(padOffset, "padOffset");
        abool(isLE2, "isLE");
        this.blockLen = blockLen;
        this.outputLen = outputLen;
        this.padOffset = padOffset;
        this.isLE = isLE2;
        this.buffer = new Uint8Array(blockLen);
        this.view = createView(this.buffer);
      }
      update(data) {
        aexists(this);
        abytes(data);
        const { view, buffer, blockLen } = this;
        const len = data.length;
        let processed = false;
        for (let pos = 0; pos < len; ) {
          const take = Math.min(blockLen - this.pos, len - pos);
          if (take === blockLen) {
            if (len - pos < 2 * blockLen && data.byteLength - pos >= blockLen) {
              buffer.set(len === blockLen ? data : data.subarray(pos, pos + blockLen));
              this.process(view, 0);
              buffer.fill(0);
              pos += blockLen;
              processed = true;
              continue;
            }
            const dataView = createView(data);
            for (; blockLen <= len - pos; pos += blockLen)
              this.process(dataView, pos);
            processed = true;
            continue;
          }
          buffer.set(pos === 0 && take === len ? data : data.subarray(pos, pos + take), this.pos);
          this.pos += take;
          pos += take;
          if (this.pos === blockLen) {
            this.process(view, 0);
            this.pos = 0;
            processed = true;
          }
        }
        this.length += data.length;
        if (processed)
          this.roundClean();
        return this;
      }
      digestInto(out) {
        aexists(this);
        aoutput(out, this);
        this.finished = true;
        const { buffer, view, blockLen, isLE: isLE2 } = this;
        let { pos } = this;
        buffer[pos++] = 128;
        buffer.fill(0, pos);
        if (this.padOffset > blockLen - pos) {
          this.process(view, 0);
          buffer.fill(0);
        }
        setU64FromNum(view, blockLen - 8, this.length * 8, isLE2);
        this.process(view, 0);
        this.roundClean();
        const len = this.outputLen;
        const outLen = len / 4;
        const state = this.get();
        if (len % 4 || outLen > state.length)
          throw new Error("invalid outputLen");
        for (let i = 0, p = 0; i < outLen; i++, p += 4) {
          const w = state[i];
          if (isLE2) {
            out[p] = w;
            out[p + 1] = w >>> 8;
            out[p + 2] = w >>> 16;
            out[p + 3] = w >>> 24;
          } else {
            out[p] = w >>> 24;
            out[p + 1] = w >>> 16;
            out[p + 2] = w >>> 8;
            out[p + 3] = w;
          }
        }
      }
      digest() {
        const { buffer, outputLen } = this;
        this.digestInto(buffer);
        const res = buffer.slice(0, outputLen);
        this.destroy();
        return res;
      }
      _cloneIntoMeta(to) {
        const { buffer, length, finished, destroyed, pos } = this;
        to.destroyed = destroyed;
        to.finished = finished;
        to.length = length;
        to.pos = pos;
        if (pos)
          to.buffer.set(buffer);
        return to;
      }
      clone() {
        return this._cloneInto();
      }
    };
    SHA256_IV = /* @__PURE__ */ _primeRoots(
      /* @__PURE__ */ new Uint32Array(8),
      Math.sqrt,
      -1516613119
    );
  }
});

// ../node_modules/@noble/hashes/sha2.js
function setBig32(out, pos, word) {
  out[pos] = word >>> 24;
  out[pos + 1] = word >>> 16;
  out[pos + 2] = word >>> 8;
  out[pos + 3] = word;
}
function sha256Compress(S, W) {
  let A = S[0], B = S[1], C = S[2], D = S[3], E = S[4], F = S[5], G = S[6], H = S[7];
  let T1 = 0, T2 = 0;
  for (let i = 0; i < 64; i += 2) {
    const j = i & 15;
    let w0 = W[j];
    if (i >= 16) {
      const W15 = W[j + 1 & 15], W22 = W[j + 14 & 15];
      w0 = (w0 + ((W15 >>> 7 | W15 << 25) ^ (W15 >>> 18 | W15 << 14) ^ W15 >>> 3) | 0) + (W[j + 9 & 15] + ((W22 >>> 17 | W22 << 15) ^ (W22 >>> 19 | W22 << 13) ^ W22 >>> 10) | 0) | 0;
      W[j] = w0;
    }
    T1 = ((H + SHA256_K[i] | 0) + w0 | 0) + (G ^ E & (F ^ G)) | 0;
    T1 = T1 + ((E >>> 6 | E << 26) ^ (E >>> 11 | E << 21) ^ (E >>> 25 | E << 7)) | 0;
    T2 = ((A >>> 2 | A << 30) ^ (A >>> 13 | A << 19) ^ (A >>> 22 | A << 10)) + (A & B ^ C & (A ^ B)) | 0;
    H = G;
    G = F;
    F = E;
    E = D + T1 | 0;
    D = C;
    C = B;
    B = A;
    A = T1 + T2 | 0;
    const j1 = i + 1 & 15;
    let w1 = W[j1];
    if (i >= 16) {
      const W15 = W[j1 + 1 & 15], W22 = W[j1 + 14 & 15];
      w1 = (w1 + ((W15 >>> 7 | W15 << 25) ^ (W15 >>> 18 | W15 << 14) ^ W15 >>> 3) | 0) + (W[j1 + 9 & 15] + ((W22 >>> 17 | W22 << 15) ^ (W22 >>> 19 | W22 << 13) ^ W22 >>> 10) | 0) | 0;
      W[j1] = w1;
    }
    T1 = ((H + SHA256_K[i + 1] | 0) + w1 | 0) + (G ^ E & (F ^ G)) | 0;
    T1 = T1 + ((E >>> 6 | E << 26) ^ (E >>> 11 | E << 21) ^ (E >>> 25 | E << 7)) | 0;
    T2 = ((A >>> 2 | A << 30) ^ (A >>> 13 | A << 19) ^ (A >>> 22 | A << 10)) + (A & B ^ C & (A ^ B)) | 0;
    H = G;
    G = F;
    F = E;
    E = D + T1 | 0;
    D = C;
    C = B;
    B = A;
    A = T1 + T2 | 0;
  }
  S[0] = A + S[0] | 0;
  S[1] = B + S[1] | 0;
  S[2] = C + S[2] | 0;
  S[3] = D + S[3] | 0;
  S[4] = E + S[4] | 0;
  S[5] = F + S[5] | 0;
  S[6] = G + S[6] | 0;
  S[7] = H + S[7] | 0;
}
function sha256OneShotCore(input, len, IV, outputLen, W, S) {
  S.set(IV);
  for (let start = 0; ; start += 64) {
    const blockLen = Math.min(64, Math.max(0, len - start));
    let pos = 0;
    for (; pos + 4 <= blockLen; pos += 4) {
      const offset = start + pos;
      W[pos >>> 2] = input[offset] << 24 | input[offset + 1] << 16 | input[offset + 2] << 8 | input[offset + 3];
    }
    for (let i = pos >>> 2; i < 16; i++)
      W[i] = 0;
    let word = 0;
    let shift = 24;
    for (; pos < blockLen; pos++, shift -= 8)
      word |= input[start + pos] << shift;
    if (len >= start && blockLen < 64)
      W[pos >>> 2] = word | 128 << shift;
    const last = len - start < 56;
    if (last)
      W[15] = len * 8;
    sha256Compress(S, W);
    if (last)
      break;
  }
  const out = new Uint8Array(outputLen);
  for (let pos = 0; pos < outputLen; pos += 4)
    setBig32(out, pos, S[pos >>> 2]);
  return out;
}
function sha256HashOneShot(input, len, IV, outputLen) {
  const shared = !sha256OneShotBusy;
  const W = shared ? SHA256_W : new Int32Array(16);
  const S = shared ? SHA256_S : new Int32Array(8);
  if (shared)
    sha256OneShotBusy = true;
  try {
    return sha256OneShotCore(input, len, IV, outputLen, W, S);
  } finally {
    for (let i = 0; i < 16; i++)
      W[i] = 0;
    for (let i = 0; i < 8; i++)
      S[i] = 0;
    if (shared)
      sha256OneShotBusy = false;
  }
}
function sha256Wrap(stateful, IV) {
  const outputLen = stateful.outputLen;
  return _wrapShortHash(stateful, 119, (input, len) => sha256HashOneShot(input, len, IV, outputLen));
}
var SHA256_K, SHA256_W, sha256OneShotBusy, SHA256_S, SHA2_32B, _SHA256, sha256;
var init_sha2 = __esm({
  "../node_modules/@noble/hashes/sha2.js"() {
    init_shim();
    init_md();
    init_utils();
    SHA256_K = /* @__PURE__ */ _primeRoots(
      /* @__PURE__ */ new Int32Array(64),
      Math.cbrt,
      -366505483
    );
    SHA256_W = /* @__PURE__ */ new Int32Array(/* @__PURE__ */ new ArrayBuffer(64));
    sha256OneShotBusy = false;
    SHA256_S = /* @__PURE__ */ new Int32Array(8);
    SHA2_32B = class extends HashMD {
      // Chaining value in one Int32Array(8), updated in place by the shared sha256Compress().
      S;
      constructor(outputLen, IV) {
        super(64, outputLen, 8, false);
        const S = new Int32Array(8);
        S.set(IV);
        this.S = S;
      }
      get() {
        return this.S;
      }
      _cloneInto(to) {
        (to ||= new this.constructor()).S.set(this.S);
        return this._cloneIntoMeta(to);
      }
      process(view, offset) {
        for (let i = 0; i < 16; i++, offset += 4)
          SHA256_W[i] = view.getInt32(offset, false);
        sha256Compress(this.S, SHA256_W);
      }
      roundClean() {
        for (let i = 0; i < 16; i++)
          SHA256_W[i] = 0;
      }
      destroy() {
        this.destroyed = true;
        this.buffer.fill(0);
        for (let i = 0; i < 8; i++)
          this.S[i] = 0;
      }
    };
    _SHA256 = class extends SHA2_32B {
      constructor() {
        super(32, SHA256_IV);
      }
    };
    sha256 = /* @__PURE__ */ sha256Wrap(
      /* @__PURE__ */ _createHasher(() => new _SHA256(), /* @__PURE__ */ oidNist(1)),
      SHA256_IV
    );
  }
});

// ../node_modules/@noble/hashes/hmac.js
var _HMAC, hmac;
var init_hmac = __esm({
  "../node_modules/@noble/hashes/hmac.js"() {
    init_shim();
    init_utils();
    _HMAC = class {
      oHash;
      iHash;
      blockLen;
      outputLen;
      canXOF = false;
      finished = false;
      destroyed = false;
      constructor(hash, key) {
        ahash(hash);
        abytes(key, void 0, "key");
        this.iHash = hash.create();
        if (typeof this.iHash.update !== "function")
          throw new Error("expected Hash instance");
        this.blockLen = this.iHash.blockLen;
        this.outputLen = this.iHash.outputLen;
        const blockLen = this.blockLen;
        const pad = new Uint8Array(blockLen);
        let hashedKey;
        let oHash;
        try {
          if (key.length > blockLen) {
            const keyHash = hash.create();
            try {
              hashedKey = new Uint8Array(_checkOutputLength(keyHash.outputLen));
              keyHash.update(key).digestInto(hashedKey);
            } finally {
              keyHash.destroy();
            }
          }
          pad.set(hashedKey ?? key);
          for (let i = 0; i < pad.length; i++)
            pad[i] ^= 54;
          this.iHash.update(pad);
          this.oHash = oHash = hash.create();
          for (let i = 0; i < pad.length; i++)
            pad[i] ^= 54 ^ 92;
          oHash.update(pad);
        } catch (error) {
          this.iHash.destroy();
          oHash?.destroy();
          throw error;
        } finally {
          clean(pad);
          if (hashedKey)
            clean(hashedKey);
        }
      }
      update(buf) {
        aexists(this);
        this.iHash.update(buf);
        return this;
      }
      digestInto(out) {
        aexists(this);
        aoutput(out, this);
        this.finished = true;
        const buf = out.subarray(0, this.outputLen);
        this.iHash.digestInto(buf);
        this.oHash.update(buf);
        this.oHash.digestInto(buf);
        this.destroy();
      }
      digest() {
        aexists(this);
        return _digestOutput(this);
      }
      _cloneInto(to) {
        const existing = to;
        to ||= Object.create(Object.getPrototypeOf(this), {});
        const { oHash, iHash, finished, destroyed, blockLen, outputLen, canXOF } = this;
        to = to;
        to.finished = finished;
        to.destroyed = destroyed;
        to.blockLen = blockLen;
        to.outputLen = outputLen;
        to.canXOF = canXOF;
        to.oHash = oHash._cloneInto(existing?.oHash);
        to.iHash = iHash._cloneInto(existing?.iHash);
        return to;
      }
      clone() {
        return this._cloneInto();
      }
      destroy() {
        this.destroyed = true;
        this.oHash.destroy();
        this.iHash.destroy();
      }
    };
    hmac = /* @__PURE__ */ (() => {
      const hmac_ = ((hash, key, message) => _hashOnce(new _HMAC(hash, key), message));
      hmac_.create = (hash, key) => new _HMAC(hash, key);
      return hmac_;
    })();
  }
});

// ../node_modules/@midnightntwrk/ledger-v9/midnight_ledger_wasm_v9_bg.wasm
var require_midnight_ledger_wasm_v9_bg = __commonJS({
  "../node_modules/@midnightntwrk/ledger-v9/midnight_ledger_wasm_v9_bg.wasm"() {
    init_shim();
  }
});

// ../node_modules/@midnightntwrk/ledger-v9/midnight_ledger_wasm_v9_bg.js
function addToExternrefTable0(obj) {
  const idx = wasm.__externref_table_alloc();
  wasm.__wbindgen_externrefs.set(idx, obj);
  return idx;
}
function _assertClass(instance, klass) {
  if (!(instance instanceof klass)) {
    throw new Error(`expected instance of ${klass.name}`);
  }
}
function getArrayJsValueFromWasm0(ptr, len) {
  ptr = ptr >>> 0;
  const mem = getDataViewMemory0();
  const result = [];
  for (let i = ptr; i < ptr + 4 * len; i += 4) {
    result.push(wasm.__wbindgen_externrefs.get(mem.getUint32(i, true)));
  }
  wasm.__externref_drop_slice(ptr, len);
  return result;
}
function getDataViewMemory0() {
  if (cachedDataViewMemory0 === null || cachedDataViewMemory0.buffer.detached === true || cachedDataViewMemory0.buffer.detached === void 0 && cachedDataViewMemory0.buffer !== wasm.memory.buffer) {
    cachedDataViewMemory0 = new DataView(wasm.memory.buffer);
  }
  return cachedDataViewMemory0;
}
function getStringFromWasm0(ptr, len) {
  ptr = ptr >>> 0;
  return decodeText(ptr, len);
}
function getUint8ArrayMemory0() {
  if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
    cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
  }
  return cachedUint8ArrayMemory0;
}
function isLikeNone(x) {
  return x === void 0 || x === null;
}
function passArray8ToWasm0(arg, malloc) {
  const ptr = malloc(arg.length * 1, 1) >>> 0;
  getUint8ArrayMemory0().set(arg, ptr / 1);
  WASM_VECTOR_LEN = arg.length;
  return ptr;
}
function passArrayJsValueToWasm0(array, malloc) {
  const ptr = malloc(array.length * 4, 4) >>> 0;
  for (let i = 0; i < array.length; i++) {
    const add = addToExternrefTable0(array[i]);
    getDataViewMemory0().setUint32(ptr + 4 * i, add, true);
  }
  WASM_VECTOR_LEN = array.length;
  return ptr;
}
function passStringToWasm0(arg, malloc, realloc) {
  if (realloc === void 0) {
    const buf = cachedTextEncoder.encode(arg);
    const ptr2 = malloc(buf.length, 1) >>> 0;
    getUint8ArrayMemory0().subarray(ptr2, ptr2 + buf.length).set(buf);
    WASM_VECTOR_LEN = buf.length;
    return ptr2;
  }
  let len = arg.length;
  let ptr = malloc(len, 1) >>> 0;
  const mem = getUint8ArrayMemory0();
  let offset = 0;
  for (; offset < len; offset++) {
    const code = arg.charCodeAt(offset);
    if (code > 127) break;
    mem[ptr + offset] = code;
  }
  if (offset !== len) {
    if (offset !== 0) {
      arg = arg.slice(offset);
    }
    ptr = realloc(ptr, len, len = offset + arg.length * 3, 1) >>> 0;
    const view = getUint8ArrayMemory0().subarray(ptr + offset, ptr + len);
    const ret = cachedTextEncoder.encodeInto(arg, view);
    offset += ret.written;
    ptr = realloc(ptr, len, offset, 1) >>> 0;
  }
  WASM_VECTOR_LEN = offset;
  return ptr;
}
function takeFromExternrefTable0(idx) {
  const value = wasm.__wbindgen_externrefs.get(idx);
  wasm.__externref_table_dealloc(idx);
  return value;
}
function decodeText(ptr, len) {
  numBytesDecoded += len;
  if (numBytesDecoded >= MAX_SAFARI_DECODE_BYTES) {
    cachedTextDecoder = new TextDecoder("utf-8", { ignoreBOM: true, fatal: true });
    cachedTextDecoder.decode();
    numBytesDecoded = len;
  }
  return cachedTextDecoder.decode(getUint8ArrayMemory0().subarray(ptr, ptr + len));
}
function __wbg_set_wasm(val) {
  wasm = val;
}
var AuthorizedClaim, Binding, ChargedState, ClaimRewardsTransaction, CoinSecretKey, ContractCall, ContractCallPrototype, ContractDeploy, ContractMaintenanceAuthority, ContractOperation, ContractOperationVersion, ContractOperationVersionedVerifierKey, ContractState, CostModel, DustActions, DustGenerationState, DustGenerationTreeInsertionPath, DustLocalState, DustLocalStateWithChanges, DustParameters, DustRegistration, DustSecretKey, DustSpend, DustState, DustStateChanges, DustStateMerkleTreeCollapsedUpdate, DustUtxoState, EncryptionSecretKey, Event, Intent, IntoUnderlyingByteSource, IntoUnderlyingSink, IntoUnderlyingSource, IrInsert, IrRemove, LedgerParameters, LedgerState, MaintenanceUpdate, MerkleTreeCollapsedUpdate, NoBinding, NoProof, PreBinding, PrePartitionContractCall, PreProof, PreTranscript, Proof, QueryContext, QueryResults, ReplaceAuthority, SignatureEnabled, SignatureErased, StateBoundedMerkleTree, StateMap, StateValue, SystemTransaction, Transaction, TransactionContext, TransactionCostModel, TransactionResult, TransactionShape, UnshieldedOffer, UtxoMeta, UtxoState, VerifiedTransaction, VerifierKeyInsert, VerifierKeyRemove, VmResults, VmStack, WellFormedStrictness, ZswapChainState, ZswapInput, ZswapLocalState, ZswapLocalStateWithChanges, ZswapOffer, ZswapOutput, ZswapSecretKeys, ZswapStateChanges, ZswapTransient, __wbindgen_enum_ReadableStreamType, AuthorizedClaimFinalization, BindingFinalization, ChargedStateFinalization, ClaimRewardsTransactionFinalization, CoinSecretKeyFinalization, ContractCallFinalization, ContractCallPrototypeFinalization, ContractDeployFinalization, ContractMaintenanceAuthorityFinalization, ContractOperationFinalization, ContractOperationVersionFinalization, ContractOperationVersionedVerifierKeyFinalization, ContractStateFinalization, CostModelFinalization, DustActionsFinalization, DustGenerationStateFinalization, DustGenerationTreeInsertionPathFinalization, DustLocalStateFinalization, DustLocalStateWithChangesFinalization, DustParametersFinalization, DustRegistrationFinalization, DustSecretKeyFinalization, DustSpendFinalization, DustStateFinalization, DustStateChangesFinalization, DustStateMerkleTreeCollapsedUpdateFinalization, DustUtxoStateFinalization, EncryptionSecretKeyFinalization, EventFinalization, IntentFinalization, IntoUnderlyingByteSourceFinalization, IntoUnderlyingSinkFinalization, IntoUnderlyingSourceFinalization, IrInsertFinalization, IrRemoveFinalization, LedgerParametersFinalization, LedgerStateFinalization, MaintenanceUpdateFinalization, MerkleTreeCollapsedUpdateFinalization, NoBindingFinalization, NoProofFinalization, PreBindingFinalization, PrePartitionContractCallFinalization, PreProofFinalization, PreTranscriptFinalization, ProofFinalization, QueryContextFinalization, QueryResultsFinalization, ReplaceAuthorityFinalization, SignatureEnabledFinalization, SignatureErasedFinalization, StateBoundedMerkleTreeFinalization, StateMapFinalization, StateValueFinalization, SystemTransactionFinalization, TransactionFinalization, TransactionContextFinalization, TransactionCostModelFinalization, TransactionResultFinalization, TransactionShapeFinalization, UnshieldedOfferFinalization, UtxoMetaFinalization, UtxoStateFinalization, VerifiedTransactionFinalization, VerifierKeyInsertFinalization, VerifierKeyRemoveFinalization, VmResultsFinalization, VmStackFinalization, WellFormedStrictnessFinalization, ZswapChainStateFinalization, ZswapInputFinalization, ZswapLocalStateFinalization, ZswapLocalStateWithChangesFinalization, ZswapOfferFinalization, ZswapOutputFinalization, ZswapSecretKeysFinalization, ZswapStateChangesFinalization, ZswapTransientFinalization, CLOSURE_DTORS, cachedDataViewMemory0, cachedUint8ArrayMemory0, cachedTextDecoder, MAX_SAFARI_DECODE_BYTES, numBytesDecoded, cachedTextEncoder, WASM_VECTOR_LEN, wasm;
var init_midnight_ledger_wasm_v9_bg = __esm({
  "../node_modules/@midnightntwrk/ledger-v9/midnight_ledger_wasm_v9_bg.js"() {
    init_shim();
    AuthorizedClaim = class _AuthorizedClaim {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_AuthorizedClaim.prototype);
        obj.__wbg_ptr = ptr;
        AuthorizedClaimFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        AuthorizedClaimFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_authorizedclaim_free(ptr, 0);
      }
      /**
       * @returns {any}
       */
      get coin() {
        const ret = wasm.authorizedclaim_coin(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {string} proof_marker
       * @param {Uint8Array} raw
       * @returns {AuthorizedClaim}
       */
      static deserialize(proof_marker, raw) {
        const ptr0 = passStringToWasm0(proof_marker, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.authorizedclaim_deserialize(ptr0, len0, raw);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _AuthorizedClaim.__wrap(ret[0]);
      }
      /**
       * @returns {AuthorizedClaim}
       */
      eraseProof() {
        const ret = wasm.authorizedclaim_eraseProof(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _AuthorizedClaim.__wrap(ret[0]);
      }
      constructor() {
        const ret = wasm.authorizedclaim_new();
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        AuthorizedClaimFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {string}
       */
      get recipient() {
        let deferred2_0;
        let deferred2_1;
        try {
          const ret = wasm.authorizedclaim_recipient(this.__wbg_ptr);
          var ptr1 = ret[0];
          var len1 = ret[1];
          if (ret[3]) {
            ptr1 = 0;
            len1 = 0;
            throw takeFromExternrefTable0(ret[2]);
          }
          deferred2_0 = ptr1;
          deferred2_1 = len1;
          return getStringFromWasm0(ptr1, len1);
        } finally {
          wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
        }
      }
      /**
       * @returns {Uint8Array}
       */
      serialize() {
        const ret = wasm.authorizedclaim_serialize(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.authorizedclaim_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) AuthorizedClaim.prototype[Symbol.dispose] = AuthorizedClaim.prototype.free;
    Binding = class _Binding {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_Binding.prototype);
        obj.__wbg_ptr = ptr;
        BindingFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        BindingFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_binding_free(ptr, 0);
      }
      /**
       * @param {Uint8Array} raw
       * @returns {Binding}
       */
      static deserialize(raw) {
        const ret = wasm.binding_deserialize(raw);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _Binding.__wrap(ret[0]);
      }
      /**
       * @returns {string}
       */
      get instance() {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.binding_instance(this.__wbg_ptr);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
      /**
       * @param {string} binding
       */
      constructor(binding) {
        const ptr0 = passStringToWasm0(binding, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.binding_new(ptr0, len0);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        BindingFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {Uint8Array}
       */
      serialize() {
        const ret = wasm.binding_serialize(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.binding_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) Binding.prototype[Symbol.dispose] = Binding.prototype.free;
    ChargedState = class _ChargedState {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_ChargedState.prototype);
        obj.__wbg_ptr = ptr;
        ChargedStateFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ChargedStateFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_chargedstate_free(ptr, 0);
      }
      /**
       * @param {StateValue} state
       */
      constructor(state) {
        _assertClass(state, StateValue);
        const ret = wasm.chargedstate_new(state.__wbg_ptr);
        this.__wbg_ptr = ret >>> 0;
        ChargedStateFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {StateValue}
       */
      get state() {
        const ret = wasm.chargedstate_state(this.__wbg_ptr);
        return StateValue.__wrap(ret);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.chargedstate_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) ChargedState.prototype[Symbol.dispose] = ChargedState.prototype.free;
    ClaimRewardsTransaction = class _ClaimRewardsTransaction {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_ClaimRewardsTransaction.prototype);
        obj.__wbg_ptr = ptr;
        ClaimRewardsTransactionFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ClaimRewardsTransactionFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_claimrewardstransaction_free(ptr, 0);
      }
      /**
       * @param {any} signature
       * @returns {ClaimRewardsTransaction}
       */
      addSignature(signature) {
        const ret = wasm.claimrewardstransaction_addSignature(this.__wbg_ptr, signature);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _ClaimRewardsTransaction.__wrap(ret[0]);
      }
      /**
       * @param {string} signature_marker
       * @param {string} network_id
       * @param {bigint} value
       * @param {any} owner
       * @param {string} nonce
       * @param {any} signature
       * @param {any} kind
       */
      constructor(signature_marker, network_id, value, owner, nonce, signature, kind) {
        const ptr0 = passStringToWasm0(signature_marker, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(network_id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passStringToWasm0(nonce, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.claimrewardstransaction_construct(ptr0, len0, ptr1, len1, value, owner, ptr2, len2, signature, kind);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        ClaimRewardsTransactionFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {Uint8Array}
       */
      get dataToSign() {
        const ret = wasm.claimrewardstransaction_dataToSign(this.__wbg_ptr);
        return ret;
      }
      /**
       * @param {string} signature_marker
       * @param {Uint8Array} raw
       * @returns {ClaimRewardsTransaction}
       */
      static deserialize(signature_marker, raw) {
        const ptr0 = passStringToWasm0(signature_marker, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.claimrewardstransaction_deserialize(ptr0, len0, raw);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _ClaimRewardsTransaction.__wrap(ret[0]);
      }
      /**
       * @returns {ClaimRewardsTransaction}
       */
      eraseSignatures() {
        const ret = wasm.claimrewardstransaction_eraseSignatures(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _ClaimRewardsTransaction.__wrap(ret[0]);
      }
      /**
       * @returns {string}
       */
      get kind() {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.claimrewardstransaction_kind(this.__wbg_ptr);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
      /**
       * @param {string} network_id
       * @param {bigint} value
       * @param {any} owner
       * @param {string} nonce
       * @param {string} kind
       * @returns {ClaimRewardsTransaction}
       */
      static new(network_id, value, owner, nonce, kind) {
        const ptr0 = passStringToWasm0(network_id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(nonce, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passStringToWasm0(kind, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.claimrewardstransaction_new(ptr0, len0, value, owner, ptr1, len1, ptr2, len2);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _ClaimRewardsTransaction.__wrap(ret[0]);
      }
      /**
       * @returns {string}
       */
      get nonce() {
        let deferred2_0;
        let deferred2_1;
        try {
          const ret = wasm.claimrewardstransaction_nonce(this.__wbg_ptr);
          var ptr1 = ret[0];
          var len1 = ret[1];
          if (ret[3]) {
            ptr1 = 0;
            len1 = 0;
            throw takeFromExternrefTable0(ret[2]);
          }
          deferred2_0 = ptr1;
          deferred2_1 = len1;
          return getStringFromWasm0(ptr1, len1);
        } finally {
          wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
        }
      }
      /**
       * @returns {any}
       */
      get owner() {
        const ret = wasm.claimrewardstransaction_owner(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @returns {Uint8Array}
       */
      serialize() {
        const ret = wasm.claimrewardstransaction_serialize(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @returns {any}
       */
      get signature() {
        const ret = wasm.claimrewardstransaction_signature(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.claimrewardstransaction_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
      /**
       * @returns {bigint}
       */
      get value() {
        const ret = wasm.claimrewardstransaction_value(this.__wbg_ptr);
        return ret;
      }
    };
    if (Symbol.dispose) ClaimRewardsTransaction.prototype[Symbol.dispose] = ClaimRewardsTransaction.prototype.free;
    CoinSecretKey = class _CoinSecretKey {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_CoinSecretKey.prototype);
        obj.__wbg_ptr = ptr;
        CoinSecretKeyFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        CoinSecretKeyFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_coinsecretkey_free(ptr, 0);
      }
      clear() {
        wasm.coinsecretkey_clear(this.__wbg_ptr);
      }
      constructor() {
        const ret = wasm.coinsecretkey_new();
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        CoinSecretKeyFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {string}
       */
      public_key() {
        let deferred2_0;
        let deferred2_1;
        try {
          const ret = wasm.coinsecretkey_public_key(this.__wbg_ptr);
          var ptr1 = ret[0];
          var len1 = ret[1];
          if (ret[3]) {
            ptr1 = 0;
            len1 = 0;
            throw takeFromExternrefTable0(ret[2]);
          }
          deferred2_0 = ptr1;
          deferred2_1 = len1;
          return getStringFromWasm0(ptr1, len1);
        } finally {
          wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
        }
      }
      /**
       * @returns {Uint8Array}
       */
      yesIKnowTheSecurityImplicationsOfThis_serialize() {
        const ret = wasm.coinsecretkey_yesIKnowTheSecurityImplicationsOfThis_serialize(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
    };
    if (Symbol.dispose) CoinSecretKey.prototype[Symbol.dispose] = CoinSecretKey.prototype.free;
    ContractCall = class _ContractCall {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_ContractCall.prototype);
        obj.__wbg_ptr = ptr;
        ContractCallFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ContractCallFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_contractcall_free(ptr, 0);
      }
      /**
       * @returns {string}
       */
      get address() {
        let deferred2_0;
        let deferred2_1;
        try {
          const ret = wasm.contractcall_address(this.__wbg_ptr);
          var ptr1 = ret[0];
          var len1 = ret[1];
          if (ret[3]) {
            ptr1 = 0;
            len1 = 0;
            throw takeFromExternrefTable0(ret[2]);
          }
          deferred2_0 = ptr1;
          deferred2_1 = len1;
          return getStringFromWasm0(ptr1, len1);
        } finally {
          wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
        }
      }
      /**
       * @returns {string}
       */
      get communicationCommitment() {
        const ret = wasm.contractcall_communicationCommitment(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @returns {any}
       */
      get entryPoint() {
        const ret = wasm.contractcall_entryPoint(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @returns {any}
       */
      get fallibleTranscript() {
        const ret = wasm.contractcall_fallibleTranscript(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @returns {any}
       */
      get guaranteedTranscript() {
        const ret = wasm.contractcall_guaranteedTranscript(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      constructor() {
        const ret = wasm.contractcall_new();
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        ContractCallFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {any}
       */
      get proof() {
        const ret = wasm.contractcall_proof(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.contractcall_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) ContractCall.prototype[Symbol.dispose] = ContractCall.prototype.free;
    ContractCallPrototype = class {
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ContractCallPrototypeFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_contractcallprototype_free(ptr, 0);
      }
      /**
       * @param {any} _parent_binding
       * @returns {ContractCall}
       */
      intoCall(_parent_binding) {
        const ret = wasm.contractcallprototype_intoCall(this.__wbg_ptr, _parent_binding);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return ContractCall.__wrap(ret[0]);
      }
      /**
       * @param {string} address
       * @param {any} entry_point
       * @param {ContractOperation} op
       * @param {any} guaranteed_public_transcript
       * @param {any} fallible_public_transcript
       * @param {any[]} private_transcript_outputs
       * @param {any} input
       * @param {any} output
       * @param {string} communication_commitment_rand
       * @param {string} key_location
       */
      constructor(address, entry_point, op, guaranteed_public_transcript, fallible_public_transcript, private_transcript_outputs, input, output, communication_commitment_rand, key_location) {
        const ptr0 = passStringToWasm0(address, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        _assertClass(op, ContractOperation);
        const ptr1 = passArrayJsValueToWasm0(private_transcript_outputs, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passStringToWasm0(communication_commitment_rand, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passStringToWasm0(key_location, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len3 = WASM_VECTOR_LEN;
        const ret = wasm.contractcallprototype_new(ptr0, len0, entry_point, op.__wbg_ptr, guaranteed_public_transcript, fallible_public_transcript, ptr1, len1, input, output, ptr2, len2, ptr3, len3);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        ContractCallPrototypeFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.contractcallprototype_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) ContractCallPrototype.prototype[Symbol.dispose] = ContractCallPrototype.prototype.free;
    ContractDeploy = class _ContractDeploy {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_ContractDeploy.prototype);
        obj.__wbg_ptr = ptr;
        ContractDeployFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ContractDeployFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_contractdeploy_free(ptr, 0);
      }
      /**
       * @returns {string}
       */
      get address() {
        let deferred2_0;
        let deferred2_1;
        try {
          const ret = wasm.contractdeploy_address(this.__wbg_ptr);
          var ptr1 = ret[0];
          var len1 = ret[1];
          if (ret[3]) {
            ptr1 = 0;
            len1 = 0;
            throw takeFromExternrefTable0(ret[2]);
          }
          deferred2_0 = ptr1;
          deferred2_1 = len1;
          return getStringFromWasm0(ptr1, len1);
        } finally {
          wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
        }
      }
      /**
       * @returns {ContractState}
       */
      get initialState() {
        const ret = wasm.contractdeploy_initialState(this.__wbg_ptr);
        return ContractState.__wrap(ret);
      }
      /**
       * @param {ContractState} initial_state
       */
      constructor(initial_state) {
        _assertClass(initial_state, ContractState);
        const ret = wasm.contractdeploy_new(initial_state.__wbg_ptr);
        this.__wbg_ptr = ret >>> 0;
        ContractDeployFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.contractdeploy_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) ContractDeploy.prototype[Symbol.dispose] = ContractDeploy.prototype.free;
    ContractMaintenanceAuthority = class _ContractMaintenanceAuthority {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_ContractMaintenanceAuthority.prototype);
        obj.__wbg_ptr = ptr;
        ContractMaintenanceAuthorityFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ContractMaintenanceAuthorityFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_contractmaintenanceauthority_free(ptr, 0);
      }
      /**
       * @returns {Array<any>}
       */
      get committee() {
        const ret = wasm.contractmaintenanceauthority_committee(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @returns {bigint}
       */
      get counter() {
        const ret = wasm.contractmaintenanceauthority_counter(this.__wbg_ptr);
        return ret;
      }
      /**
       * @param {Uint8Array} raw
       * @returns {ContractMaintenanceAuthority}
       */
      static deserialize(raw) {
        const ret = wasm.contractmaintenanceauthority_deserialize(raw);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _ContractMaintenanceAuthority.__wrap(ret[0]);
      }
      /**
       * @param {Array<any>} committee
       * @param {number} threshold
       * @param {bigint | null} [counter]
       */
      constructor(committee, threshold, counter) {
        const ret = wasm.contractmaintenanceauthority_new(committee, threshold, isLikeNone(counter) ? 0 : addToExternrefTable0(counter));
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        ContractMaintenanceAuthorityFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {any}
       */
      serialize() {
        const ret = wasm.contractmaintenanceauthority_serialize(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @returns {number}
       */
      get threshold() {
        const ret = wasm.contractmaintenanceauthority_threshold(this.__wbg_ptr);
        return ret >>> 0;
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.contractmaintenanceauthority_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) ContractMaintenanceAuthority.prototype[Symbol.dispose] = ContractMaintenanceAuthority.prototype.free;
    ContractOperation = class _ContractOperation {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_ContractOperation.prototype);
        obj.__wbg_ptr = ptr;
        ContractOperationFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ContractOperationFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_contractoperation_free(ptr, 0);
      }
      /**
       * @param {Uint8Array} raw
       * @returns {ContractOperation}
       */
      static deserialize(raw) {
        const ret = wasm.contractoperation_deserialize(raw);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _ContractOperation.__wrap(ret[0]);
      }
      constructor() {
        const ret = wasm.contractoperation_new();
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        ContractOperationFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {any}
       */
      serialize() {
        const ret = wasm.contractoperation_serialize(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {Uint8Array} key
       */
      set verifierKey(key) {
        const ret = wasm.contractoperation_set_verifier_key(this.__wbg_ptr, key);
        if (ret[1]) {
          throw takeFromExternrefTable0(ret[0]);
        }
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.contractoperation_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
      /**
       * @returns {any}
       */
      get verifierKey() {
        const ret = wasm.contractoperation_verifier_key(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
    };
    if (Symbol.dispose) ContractOperation.prototype[Symbol.dispose] = ContractOperation.prototype.free;
    ContractOperationVersion = class _ContractOperationVersion {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_ContractOperationVersion.prototype);
        obj.__wbg_ptr = ptr;
        ContractOperationVersionFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ContractOperationVersionFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_contractoperationversion_free(ptr, 0);
      }
      /**
       * @param {string} version
       */
      constructor(version) {
        const ptr0 = passStringToWasm0(version, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.contractoperationversion_new(ptr0, len0);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        ContractOperationVersionFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.contractoperationversion_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
      /**
       * @returns {string}
       */
      get version() {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.contractoperationversion_version(this.__wbg_ptr);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) ContractOperationVersion.prototype[Symbol.dispose] = ContractOperationVersion.prototype.free;
    ContractOperationVersionedVerifierKey = class _ContractOperationVersionedVerifierKey {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_ContractOperationVersionedVerifierKey.prototype);
        obj.__wbg_ptr = ptr;
        ContractOperationVersionedVerifierKeyFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ContractOperationVersionedVerifierKeyFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_contractoperationversionedverifierkey_free(ptr, 0);
      }
      /**
       * @param {string} version
       * @param {Uint8Array} raw_vk
       */
      constructor(version, raw_vk) {
        const ptr0 = passStringToWasm0(version, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.contractoperationversionedverifierkey_new(ptr0, len0, raw_vk);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        ContractOperationVersionedVerifierKeyFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {Uint8Array}
       */
      get rawVk() {
        const ret = wasm.contractoperationversionedverifierkey_raw_vk(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.contractoperationversionedverifierkey_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
      /**
       * @returns {string}
       */
      get version() {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.contractoperationversionedverifierkey_version(this.__wbg_ptr);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) ContractOperationVersionedVerifierKey.prototype[Symbol.dispose] = ContractOperationVersionedVerifierKey.prototype.free;
    ContractState = class _ContractState {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_ContractState.prototype);
        obj.__wbg_ptr = ptr;
        ContractStateFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ContractStateFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_contractstate_free(ptr, 0);
      }
      /**
       * @returns {Map<any, any>}
       */
      get balance() {
        const ret = wasm.contractstate_balance(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @returns {ChargedState}
       */
      get data() {
        const ret = wasm.contractstate_data(this.__wbg_ptr);
        return ChargedState.__wrap(ret);
      }
      /**
       * @param {Uint8Array} raw
       * @returns {ContractState}
       */
      static deserialize(raw) {
        const ret = wasm.contractstate_deserialize(raw);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _ContractState.__wrap(ret[0]);
      }
      /**
       * @returns {ContractMaintenanceAuthority}
       */
      get maintenanceAuthority() {
        const ret = wasm.contractstate_maintenance_authority(this.__wbg_ptr);
        return ContractMaintenanceAuthority.__wrap(ret);
      }
      constructor() {
        const ret = wasm.contractstate_new();
        this.__wbg_ptr = ret >>> 0;
        ContractStateFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @param {any} operation
       * @returns {ContractOperation | undefined}
       */
      operation(operation) {
        const ret = wasm.contractstate_operation(this.__wbg_ptr, operation);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return ret[0] === 0 ? void 0 : ContractOperation.__wrap(ret[0]);
      }
      /**
       * @returns {any[]}
       */
      operations() {
        const ret = wasm.contractstate_operations(this.__wbg_ptr);
        var v1 = getArrayJsValueFromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
      }
      /**
       * @param {any} query
       * @param {CostModel} cost_model
       * @returns {any}
       */
      query(query, cost_model) {
        _assertClass(cost_model, CostModel);
        const ret = wasm.contractstate_query(this.__wbg_ptr, query, cost_model.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @returns {any}
       */
      serialize() {
        const ret = wasm.contractstate_serialize(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {any} operation
       * @param {ContractOperation} value
       */
      setOperation(operation, value) {
        _assertClass(value, ContractOperation);
        const ret = wasm.contractstate_setOperation(this.__wbg_ptr, operation, value.__wbg_ptr);
        if (ret[1]) {
          throw takeFromExternrefTable0(ret[0]);
        }
      }
      /**
       * @param {Map<any, any>} value_map
       */
      set balance(value_map) {
        const ret = wasm.contractstate_set_balance(this.__wbg_ptr, value_map);
        if (ret[1]) {
          throw takeFromExternrefTable0(ret[0]);
        }
      }
      /**
       * @param {ChargedState} data
       */
      set data(data) {
        _assertClass(data, ChargedState);
        wasm.contractstate_set_data(this.__wbg_ptr, data.__wbg_ptr);
      }
      /**
       * @param {ContractMaintenanceAuthority} authority
       */
      set maintenanceAuthority(authority) {
        _assertClass(authority, ContractMaintenanceAuthority);
        wasm.contractstate_set_maintenance_authority(this.__wbg_ptr, authority.__wbg_ptr);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.contractstate_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) ContractState.prototype[Symbol.dispose] = ContractState.prototype.free;
    CostModel = class _CostModel {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_CostModel.prototype);
        obj.__wbg_ptr = ptr;
        CostModelFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        CostModelFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_costmodel_free(ptr, 0);
      }
      /**
       * @returns {CostModel}
       */
      static initialCostModel() {
        const ret = wasm.costmodel_initialCostModel();
        return _CostModel.__wrap(ret);
      }
      constructor() {
        const ret = wasm.costmodel_new();
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        CostModelFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.costmodel_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) CostModel.prototype[Symbol.dispose] = CostModel.prototype.free;
    DustActions = class _DustActions {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_DustActions.prototype);
        obj.__wbg_ptr = ptr;
        DustActionsFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        DustActionsFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_dustactions_free(ptr, 0);
      }
      /**
       * @returns {Date}
       */
      get ctime() {
        const ret = wasm.dustactions_ctime(this.__wbg_ptr);
        return ret;
      }
      /**
       * @param {string} signature_marker
       * @param {string} proof_marker
       * @param {Uint8Array} raw
       * @returns {DustActions}
       */
      static deserialize(signature_marker, proof_marker, raw) {
        const ptr0 = passStringToWasm0(signature_marker, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(proof_marker, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.dustactions_deserialize(ptr0, len0, ptr1, len1, raw);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _DustActions.__wrap(ret[0]);
      }
      /**
       * @param {string} signature_marker
       * @param {string} proof_marker
       * @param {Date} ctime
       * @param {any} spends
       * @param {any} registrations
       */
      constructor(signature_marker, proof_marker, ctime, spends, registrations) {
        const ptr0 = passStringToWasm0(signature_marker, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(proof_marker, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.dustactions_new(ptr0, len0, ptr1, len1, ctime, spends, registrations);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        DustActionsFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {DustRegistration[]}
       */
      get registrations() {
        const ret = wasm.dustactions_registrations(this.__wbg_ptr);
        if (ret[3]) {
          throw takeFromExternrefTable0(ret[2]);
        }
        var v1 = getArrayJsValueFromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
      }
      /**
       * @returns {Uint8Array}
       */
      serialize() {
        const ret = wasm.dustactions_serialize(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {Date} ctime
       */
      set ctime(ctime) {
        const ret = wasm.dustactions_set_ctime(this.__wbg_ptr, ctime);
        if (ret[1]) {
          throw takeFromExternrefTable0(ret[0]);
        }
      }
      /**
       * @param {any} registrations
       */
      set registrations(registrations) {
        const ret = wasm.dustactions_set_registrations(this.__wbg_ptr, registrations);
        if (ret[1]) {
          throw takeFromExternrefTable0(ret[0]);
        }
      }
      /**
       * @param {any} spends
       */
      set spends(spends) {
        const ret = wasm.dustactions_set_spends(this.__wbg_ptr, spends);
        if (ret[1]) {
          throw takeFromExternrefTable0(ret[0]);
        }
      }
      /**
       * @returns {DustSpend[]}
       */
      get spends() {
        const ret = wasm.dustactions_spends(this.__wbg_ptr);
        if (ret[3]) {
          throw takeFromExternrefTable0(ret[2]);
        }
        var v1 = getArrayJsValueFromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.dustactions_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) DustActions.prototype[Symbol.dispose] = DustActions.prototype.free;
    DustGenerationState = class _DustGenerationState {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_DustGenerationState.prototype);
        obj.__wbg_ptr = ptr;
        DustGenerationStateFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        DustGenerationStateFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_dustgenerationstate_free(ptr, 0);
      }
      /**
       * @param {Uint8Array} raw
       * @returns {DustGenerationState}
       */
      static deserialize(raw) {
        const ret = wasm.dustgenerationstate_deserialize(raw);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _DustGenerationState.__wrap(ret[0]);
      }
      constructor() {
        const ret = wasm.dustgenerationstate_new();
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        DustGenerationStateFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {Uint8Array}
       */
      serialize() {
        const ret = wasm.dustgenerationstate_serialize(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.dustgenerationstate_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) DustGenerationState.prototype[Symbol.dispose] = DustGenerationState.prototype.free;
    DustGenerationTreeInsertionPath = class _DustGenerationTreeInsertionPath {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_DustGenerationTreeInsertionPath.prototype);
        obj.__wbg_ptr = ptr;
        DustGenerationTreeInsertionPathFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        DustGenerationTreeInsertionPathFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_dustgenerationtreeinsertionpath_free(ptr, 0);
      }
      /**
       * @param {Uint8Array} raw
       * @returns {DustGenerationTreeInsertionPath}
       */
      static deserialize(raw) {
        const ret = wasm.dustgenerationtreeinsertionpath_deserialize(raw);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _DustGenerationTreeInsertionPath.__wrap(ret[0]);
      }
      /**
       * @param {DustGenerationState} state
       * @param {bigint} index
       */
      constructor(state, index) {
        _assertClass(state, DustGenerationState);
        const ret = wasm.dustgenerationtreeinsertionpath_new(state.__wbg_ptr, index);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        DustGenerationTreeInsertionPathFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {Uint8Array}
       */
      serialize() {
        const ret = wasm.dustgenerationtreeinsertionpath_serialize(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.dustgenerationtreeinsertionpath_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) DustGenerationTreeInsertionPath.prototype[Symbol.dispose] = DustGenerationTreeInsertionPath.prototype.free;
    DustLocalState = class _DustLocalState {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_DustLocalState.prototype);
        obj.__wbg_ptr = ptr;
        DustLocalStateFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        DustLocalStateFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_dustlocalstate_free(ptr, 0);
      }
      /**
       * @param {bigint} nullifier
       * @param {any} utxo
       * @param {Date | null} [pending_until]
       * @returns {DustLocalState}
       */
      addUtxo(nullifier, utxo, pending_until) {
        const ret = wasm.dustlocalstate_addUtxo(this.__wbg_ptr, nullifier, utxo, isLikeNone(pending_until) ? 0 : addToExternrefTable0(pending_until));
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _DustLocalState.__wrap(ret[0]);
      }
      /**
       * @param {DustStateMerkleTreeCollapsedUpdate} update
       * @returns {DustLocalState}
       */
      applyCommitmentCollapsedUpdate(update) {
        _assertClass(update, DustStateMerkleTreeCollapsedUpdate);
        const ret = wasm.dustlocalstate_applyCommitmentCollapsedUpdate(this.__wbg_ptr, update.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _DustLocalState.__wrap(ret[0]);
      }
      /**
       * @param {DustStateMerkleTreeCollapsedUpdate} update
       * @returns {DustLocalState}
       */
      applyGenerationCollapsedUpdate(update) {
        _assertClass(update, DustStateMerkleTreeCollapsedUpdate);
        const ret = wasm.dustlocalstate_applyGenerationCollapsedUpdate(this.__wbg_ptr, update.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _DustLocalState.__wrap(ret[0]);
      }
      /**
       * @param {bigint} commitment_index_start
       * @param {bigint} commitment_index_end
       * @returns {DustLocalState}
       */
      collapseCommitmentTree(commitment_index_start, commitment_index_end) {
        const ret = wasm.dustlocalstate_collapseCommitmentTree(this.__wbg_ptr, commitment_index_start, commitment_index_end);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _DustLocalState.__wrap(ret[0]);
      }
      /**
       * @param {bigint} generation_index_start
       * @param {bigint} generation_index_end
       * @returns {DustLocalState}
       */
      collapseGenerationTree(generation_index_start, generation_index_end) {
        const ret = wasm.dustlocalstate_collapseGenerationTree(this.__wbg_ptr, generation_index_start, generation_index_end);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _DustLocalState.__wrap(ret[0]);
      }
      /**
       * @returns {bigint}
       */
      get commitmentTreeFirstFree() {
        const ret = wasm.dustlocalstate_commitmentTreeFirstFree(this.__wbg_ptr);
        return BigInt.asUintN(64, ret);
      }
      /**
       * @returns {any}
       */
      commitmentTreeRoot() {
        const ret = wasm.dustlocalstate_commitmentTreeRoot(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {Uint8Array} raw
       * @returns {DustLocalState}
       */
      static deserialize(raw) {
        const ret = wasm.dustlocalstate_deserialize(raw);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _DustLocalState.__wrap(ret[0]);
      }
      /**
       * @param {bigint} nullifier
       * @returns {any}
       */
      findUtxoByNullifier(nullifier) {
        const ret = wasm.dustlocalstate_findUtxoByNullifier(this.__wbg_ptr, nullifier);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @returns {bigint}
       */
      get generatingTreeFirstFree() {
        const ret = wasm.dustlocalstate_generatingTreeFirstFree(this.__wbg_ptr);
        return BigInt.asUintN(64, ret);
      }
      /**
       * @returns {any}
       */
      generatingTreeRoot() {
        const ret = wasm.dustlocalstate_generatingTreeRoot(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {any} qdo
       * @returns {any}
       */
      generationInfo(qdo) {
        const ret = wasm.dustlocalstate_generationInfo(this.__wbg_ptr, qdo);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {bigint} commitment_index
       * @param {any} qdo
       * @param {boolean} own_qdo
       * @returns {DustLocalState}
       */
      insertCommitment(commitment_index, qdo, own_qdo) {
        const ret = wasm.dustlocalstate_insertCommitment(this.__wbg_ptr, commitment_index, qdo, own_qdo);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _DustLocalState.__wrap(ret[0]);
      }
      /**
       * @param {bigint} generation_index
       * @param {any} generation
       * @param {string | null} [initial_nonce]
       * @returns {DustLocalState}
       */
      insertGenerationInfo(generation_index, generation, initial_nonce) {
        var ptr0 = isLikeNone(initial_nonce) ? 0 : passStringToWasm0(initial_nonce, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        var len0 = WASM_VECTOR_LEN;
        const ret = wasm.dustlocalstate_insertGenerationInfo(this.__wbg_ptr, generation_index, generation, ptr0, len0);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _DustLocalState.__wrap(ret[0]);
      }
      /**
       * @param {DustParameters} params
       */
      constructor(params) {
        _assertClass(params, DustParameters);
        const ret = wasm.dustlocalstate_new(params.__wbg_ptr);
        this.__wbg_ptr = ret >>> 0;
        DustLocalStateFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {Map<any, any>}
       */
      get nullifiers() {
        const ret = wasm.dustlocalstate_nullifiers(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @returns {DustParameters}
       */
      get params() {
        const ret = wasm.dustlocalstate_params(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return DustParameters.__wrap(ret[0]);
      }
      /**
       * @param {Date} time
       * @returns {DustLocalState}
       */
      processTtls(time) {
        const ret = wasm.dustlocalstate_processTtls(this.__wbg_ptr, time);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _DustLocalState.__wrap(ret[0]);
      }
      /**
       * @param {bigint} commitment_index
       * @returns {DustLocalState}
       */
      removeCommitment(commitment_index) {
        const ret = wasm.dustlocalstate_removeCommitment(this.__wbg_ptr, commitment_index);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _DustLocalState.__wrap(ret[0]);
      }
      /**
       * @param {bigint} generation_index
       * @param {any} generation
       * @returns {DustLocalState}
       */
      removeGenerationInfo(generation_index, generation) {
        const ret = wasm.dustlocalstate_removeGenerationInfo(this.__wbg_ptr, generation_index, generation);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _DustLocalState.__wrap(ret[0]);
      }
      /**
       * @param {bigint} nullifier
       * @returns {DustLocalState}
       */
      removeUtxo(nullifier) {
        const ret = wasm.dustlocalstate_removeUtxo(this.__wbg_ptr, nullifier);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _DustLocalState.__wrap(ret[0]);
      }
      /**
       * @param {DustSecretKey} sk
       * @param {Event[]} events
       * @returns {DustLocalState}
       */
      replayEvents(sk, events) {
        _assertClass(sk, DustSecretKey);
        const ptr0 = passArrayJsValueToWasm0(events, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.dustlocalstate_replayEvents(this.__wbg_ptr, sk.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _DustLocalState.__wrap(ret[0]);
      }
      /**
       * @param {DustSecretKey} sk
       * @param {Event[]} events
       * @returns {DustLocalStateWithChanges}
       */
      replayEventsWithChanges(sk, events) {
        _assertClass(sk, DustSecretKey);
        const ptr0 = passArrayJsValueToWasm0(events, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.dustlocalstate_replayEventsWithChanges(this.__wbg_ptr, sk.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return DustLocalStateWithChanges.__wrap(ret[0]);
      }
      /**
       * @param {DustSecretKey} sk
       * @param {Uint8Array} raw_events
       * @returns {DustLocalStateWithChanges}
       */
      replayRawEvents(sk, raw_events) {
        _assertClass(sk, DustSecretKey);
        const ptr0 = passArray8ToWasm0(raw_events, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.dustlocalstate_replayRawEvents(this.__wbg_ptr, sk.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return DustLocalStateWithChanges.__wrap(ret[0]);
      }
      /**
       * @returns {Uint8Array}
       */
      serialize() {
        const ret = wasm.dustlocalstate_serialize(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {Date} sync_time
       */
      set syncTime(sync_time) {
        const ret = wasm.dustlocalstate_set_syncTime(this.__wbg_ptr, sync_time);
        if (ret[1]) {
          throw takeFromExternrefTable0(ret[0]);
        }
      }
      /**
       * @param {DustSecretKey} sk
       * @param {any} utxo
       * @param {bigint} v_fee
       * @param {Date} ctime
       * @returns {Array<any>}
       */
      spend(sk, utxo, v_fee, ctime) {
        _assertClass(sk, DustSecretKey);
        const ret = wasm.dustlocalstate_spend(this.__wbg_ptr, sk.__wbg_ptr, utxo, v_fee, ctime);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @returns {Date}
       */
      get syncTime() {
        const ret = wasm.dustlocalstate_syncTime(this.__wbg_ptr);
        return ret;
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.dustlocalstate_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
      /**
       * @param {DustGenerationTreeInsertionPath} insertion
       * @returns {DustLocalState}
       */
      updateGenerationTreeFromEvidence(insertion) {
        _assertClass(insertion, DustGenerationTreeInsertionPath);
        const ret = wasm.dustlocalstate_updateGenerationTreeFromEvidence(this.__wbg_ptr, insertion.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _DustLocalState.__wrap(ret[0]);
      }
      /**
       * @returns {any[]}
       */
      get utxos() {
        const ret = wasm.dustlocalstate_utxos(this.__wbg_ptr);
        if (ret[3]) {
          throw takeFromExternrefTable0(ret[2]);
        }
        var v1 = getArrayJsValueFromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
      }
      /**
       * @param {Date} time
       * @returns {bigint}
       */
      walletBalance(time) {
        const ret = wasm.dustlocalstate_walletBalance(this.__wbg_ptr, time);
        return ret;
      }
    };
    if (Symbol.dispose) DustLocalState.prototype[Symbol.dispose] = DustLocalState.prototype.free;
    DustLocalStateWithChanges = class _DustLocalStateWithChanges {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_DustLocalStateWithChanges.prototype);
        obj.__wbg_ptr = ptr;
        DustLocalStateWithChangesFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        DustLocalStateWithChangesFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_dustlocalstatewithchanges_free(ptr, 0);
      }
      /**
       * @returns {DustStateChanges[]}
       */
      get changes() {
        const ret = wasm.dustlocalstatewithchanges_changes(this.__wbg_ptr);
        var v1 = getArrayJsValueFromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
      }
      /**
       * @returns {DustLocalState}
       */
      get state() {
        const ret = wasm.dustlocalstatewithchanges_state(this.__wbg_ptr);
        return DustLocalState.__wrap(ret);
      }
    };
    if (Symbol.dispose) DustLocalStateWithChanges.prototype[Symbol.dispose] = DustLocalStateWithChanges.prototype.free;
    DustParameters = class _DustParameters {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_DustParameters.prototype);
        obj.__wbg_ptr = ptr;
        DustParametersFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        DustParametersFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_dustparameters_free(ptr, 0);
      }
      /**
       * @param {Uint8Array} raw
       * @returns {DustParameters}
       */
      static deserialize(raw) {
        const ret = wasm.dustparameters_deserialize(raw);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _DustParameters.__wrap(ret[0]);
      }
      /**
       * @returns {bigint}
       */
      get dustGracePeriodSeconds() {
        const ret = wasm.dustparameters_dustGracePeriodSeconds(this.__wbg_ptr);
        return ret;
      }
      /**
       * @returns {bigint}
       */
      get generationDecayRate() {
        const ret = wasm.dustparameters_generationDecayRate(this.__wbg_ptr);
        return ret;
      }
      /**
       * @param {bigint} night_dust_ratio
       * @param {bigint} generation_decay_rate
       * @param {bigint} dust_grace_period_seconds
       */
      constructor(night_dust_ratio, generation_decay_rate, dust_grace_period_seconds) {
        const ret = wasm.dustparameters_new(night_dust_ratio, generation_decay_rate, dust_grace_period_seconds);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        DustParametersFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {bigint}
       */
      get nightDustRatio() {
        const ret = wasm.dustparameters_nightDustRatio(this.__wbg_ptr);
        return ret;
      }
      /**
       * @returns {Uint8Array}
       */
      serialize() {
        const ret = wasm.dustparameters_serialize(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {bigint} dust_grace_period_seconds
       */
      set dustGracePeriodSeconds(dust_grace_period_seconds) {
        const ret = wasm.dustparameters_set_dustGracePeriodSeconds(this.__wbg_ptr, dust_grace_period_seconds);
        if (ret[1]) {
          throw takeFromExternrefTable0(ret[0]);
        }
      }
      /**
       * @param {bigint} generation_decay_rate
       */
      set generationDecayRate(generation_decay_rate) {
        const ret = wasm.dustparameters_set_generationDecayRate(this.__wbg_ptr, generation_decay_rate);
        if (ret[1]) {
          throw takeFromExternrefTable0(ret[0]);
        }
      }
      /**
       * @param {bigint} night_dust_ratio
       */
      set nightDustRatio(night_dust_ratio) {
        const ret = wasm.dustparameters_set_nightDustRatio(this.__wbg_ptr, night_dust_ratio);
        if (ret[1]) {
          throw takeFromExternrefTable0(ret[0]);
        }
      }
      /**
       * @returns {bigint}
       */
      get timeToCapSeconds() {
        const ret = wasm.dustparameters_timeToCapSeconds(this.__wbg_ptr);
        return ret;
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.dustparameters_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) DustParameters.prototype[Symbol.dispose] = DustParameters.prototype.free;
    DustRegistration = class _DustRegistration {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_DustRegistration.prototype);
        obj.__wbg_ptr = ptr;
        DustRegistrationFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        DustRegistrationFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_dustregistration_free(ptr, 0);
      }
      /**
       * @returns {bigint}
       */
      get allowFeePayment() {
        const ret = wasm.dustregistration_allowFeePayment(this.__wbg_ptr);
        return ret;
      }
      /**
       * @param {string} signature_marker
       * @param {Uint8Array} raw
       * @returns {DustRegistration}
       */
      static deserialize(signature_marker, raw) {
        const ptr0 = passStringToWasm0(signature_marker, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.dustregistration_deserialize(ptr0, len0, raw);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _DustRegistration.__wrap(ret[0]);
      }
      /**
       * @returns {bigint | undefined}
       */
      get dustAddress() {
        const ret = wasm.dustregistration_dustAddress(this.__wbg_ptr);
        return ret;
      }
      /**
       * @param {string} signature_marker
       * @param {any} night_key
       * @param {bigint | null | undefined} dust_address
       * @param {bigint} allow_fee_payment
       * @param {any} signature
       */
      constructor(signature_marker, night_key, dust_address, allow_fee_payment, signature) {
        const ptr0 = passStringToWasm0(signature_marker, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.dustregistration_new(ptr0, len0, night_key, isLikeNone(dust_address) ? 0 : addToExternrefTable0(dust_address), allow_fee_payment, signature);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        DustRegistrationFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {any}
       */
      get nightKey() {
        const ret = wasm.dustregistration_nightKey(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @returns {Uint8Array}
       */
      serialize() {
        const ret = wasm.dustregistration_serialize(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {bigint} allow_fee_payment
       */
      set allowFeePayment(allow_fee_payment) {
        const ret = wasm.dustregistration_set_allowFeePayment(this.__wbg_ptr, allow_fee_payment);
        if (ret[1]) {
          throw takeFromExternrefTable0(ret[0]);
        }
      }
      /**
       * @param {bigint | null} [dust_address]
       */
      set dustAddress(dust_address) {
        const ret = wasm.dustregistration_set_dustAddress(this.__wbg_ptr, isLikeNone(dust_address) ? 0 : addToExternrefTable0(dust_address));
        if (ret[1]) {
          throw takeFromExternrefTable0(ret[0]);
        }
      }
      /**
       * @param {any} night_key
       */
      set nightKey(night_key) {
        const ret = wasm.dustregistration_set_nightKey(this.__wbg_ptr, night_key);
        if (ret[1]) {
          throw takeFromExternrefTable0(ret[0]);
        }
      }
      /**
       * @param {any} signature
       */
      set signature(signature) {
        const ret = wasm.dustregistration_set_signature(this.__wbg_ptr, signature);
        if (ret[1]) {
          throw takeFromExternrefTable0(ret[0]);
        }
      }
      /**
       * @returns {any}
       */
      get signature() {
        const ret = wasm.dustregistration_signature(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.dustregistration_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) DustRegistration.prototype[Symbol.dispose] = DustRegistration.prototype.free;
    DustSecretKey = class _DustSecretKey {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_DustSecretKey.prototype);
        obj.__wbg_ptr = ptr;
        DustSecretKeyFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        DustSecretKeyFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_dustsecretkey_free(ptr, 0);
      }
      clear() {
        wasm.dustsecretkey_clear(this.__wbg_ptr);
      }
      /**
       * @param {bigint} bigint
       * @returns {DustSecretKey}
       */
      static fromBigint(bigint) {
        const ret = wasm.dustsecretkey_fromBigint(bigint);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _DustSecretKey.__wrap(ret[0]);
      }
      /**
       * @param {Uint8Array} seed
       * @returns {DustSecretKey}
       */
      static fromSeed(seed) {
        const ret = wasm.dustsecretkey_fromSeed(seed);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _DustSecretKey.__wrap(ret[0]);
      }
      constructor() {
        const ret = wasm.dustsecretkey_new();
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        DustSecretKeyFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {bigint}
       */
      get publicKey() {
        const ret = wasm.dustsecretkey_publicKey(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
    };
    if (Symbol.dispose) DustSecretKey.prototype[Symbol.dispose] = DustSecretKey.prototype.free;
    DustSpend = class _DustSpend {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_DustSpend.prototype);
        obj.__wbg_ptr = ptr;
        DustSpendFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        DustSpendFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_dustspend_free(ptr, 0);
      }
      constructor() {
        const ret = wasm.dustspend_new();
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        DustSpendFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {bigint}
       */
      get newCommitment() {
        const ret = wasm.dustspend_newCommitment(this.__wbg_ptr);
        return ret;
      }
      /**
       * @returns {bigint}
       */
      get oldNullifier() {
        const ret = wasm.dustspend_oldNullifier(this.__wbg_ptr);
        return ret;
      }
      /**
       * @returns {any}
       */
      get proof() {
        const ret = wasm.dustspend_proof(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.dustspend_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
      /**
       * @returns {bigint}
       */
      get vFee() {
        const ret = wasm.dustspend_vFee(this.__wbg_ptr);
        return ret;
      }
    };
    if (Symbol.dispose) DustSpend.prototype[Symbol.dispose] = DustSpend.prototype.free;
    DustState = class _DustState {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_DustState.prototype);
        obj.__wbg_ptr = ptr;
        DustStateFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        DustStateFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_duststate_free(ptr, 0);
      }
      /**
       * @param {Uint8Array} raw
       * @returns {DustState}
       */
      static deserialize(raw) {
        const ret = wasm.duststate_deserialize(raw);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _DustState.__wrap(ret[0]);
      }
      /**
       * @returns {DustGenerationState}
       */
      get generation() {
        const ret = wasm.duststate_generation(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return DustGenerationState.__wrap(ret[0]);
      }
      constructor() {
        const ret = wasm.duststate_new();
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        DustStateFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {Uint8Array}
       */
      serialize() {
        const ret = wasm.duststate_serialize(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.duststate_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
      /**
       * @returns {DustUtxoState}
       */
      get utxo() {
        const ret = wasm.duststate_utxo(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return DustUtxoState.__wrap(ret[0]);
      }
    };
    if (Symbol.dispose) DustState.prototype[Symbol.dispose] = DustState.prototype.free;
    DustStateChanges = class _DustStateChanges {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_DustStateChanges.prototype);
        obj.__wbg_ptr = ptr;
        DustStateChangesFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        DustStateChangesFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_duststatechanges_free(ptr, 0);
      }
      /**
       * @param {string} source
       * @param {any[]} received_utxos
       * @param {any[]} spent_utxos
       */
      constructor(source, received_utxos, spent_utxos) {
        const ptr0 = passStringToWasm0(source, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayJsValueToWasm0(received_utxos, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayJsValueToWasm0(spent_utxos, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.duststatechanges_new(ptr0, len0, ptr1, len1, ptr2, len2);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        DustStateChangesFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {Array<any>}
       */
      get receivedUtxos() {
        const ret = wasm.duststatechanges_receivedUtxos(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @returns {string}
       */
      get source() {
        let deferred2_0;
        let deferred2_1;
        try {
          const ret = wasm.duststatechanges_source(this.__wbg_ptr);
          var ptr1 = ret[0];
          var len1 = ret[1];
          if (ret[3]) {
            ptr1 = 0;
            len1 = 0;
            throw takeFromExternrefTable0(ret[2]);
          }
          deferred2_0 = ptr1;
          deferred2_1 = len1;
          return getStringFromWasm0(ptr1, len1);
        } finally {
          wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
        }
      }
      /**
       * @returns {Array<any>}
       */
      get spentUtxos() {
        const ret = wasm.duststatechanges_spentUtxos(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.duststatechanges_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) DustStateChanges.prototype[Symbol.dispose] = DustStateChanges.prototype.free;
    DustStateMerkleTreeCollapsedUpdate = class _DustStateMerkleTreeCollapsedUpdate {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_DustStateMerkleTreeCollapsedUpdate.prototype);
        obj.__wbg_ptr = ptr;
        DustStateMerkleTreeCollapsedUpdateFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        DustStateMerkleTreeCollapsedUpdateFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_duststatemerkletreecollapsedupdate_free(ptr, 0);
      }
      /**
       * @param {Uint8Array} raw
       * @returns {DustStateMerkleTreeCollapsedUpdate}
       */
      static deserialize(raw) {
        const ret = wasm.duststatemerkletreecollapsedupdate_deserialize(raw);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _DustStateMerkleTreeCollapsedUpdate.__wrap(ret[0]);
      }
      constructor() {
        const ret = wasm.duststatemerkletreecollapsedupdate_new();
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        DustStateMerkleTreeCollapsedUpdateFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @param {DustUtxoState} state
       * @param {bigint} start
       * @param {bigint} end
       * @returns {DustStateMerkleTreeCollapsedUpdate}
       */
      static newFromCommitmentTree(state, start, end) {
        _assertClass(state, DustUtxoState);
        const ret = wasm.duststatemerkletreecollapsedupdate_newFromCommitmentTree(state.__wbg_ptr, start, end);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _DustStateMerkleTreeCollapsedUpdate.__wrap(ret[0]);
      }
      /**
       * @param {DustGenerationState} state
       * @param {bigint} start
       * @param {bigint} end
       * @returns {DustStateMerkleTreeCollapsedUpdate}
       */
      static newFromGenerationTree(state, start, end) {
        _assertClass(state, DustGenerationState);
        const ret = wasm.duststatemerkletreecollapsedupdate_newFromGenerationTree(state.__wbg_ptr, start, end);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _DustStateMerkleTreeCollapsedUpdate.__wrap(ret[0]);
      }
      /**
       * @returns {Uint8Array}
       */
      serialize() {
        const ret = wasm.duststatemerkletreecollapsedupdate_serialize(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.duststatemerkletreecollapsedupdate_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) DustStateMerkleTreeCollapsedUpdate.prototype[Symbol.dispose] = DustStateMerkleTreeCollapsedUpdate.prototype.free;
    DustUtxoState = class _DustUtxoState {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_DustUtxoState.prototype);
        obj.__wbg_ptr = ptr;
        DustUtxoStateFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        DustUtxoStateFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_dustutxostate_free(ptr, 0);
      }
      /**
       * @param {Uint8Array} raw
       * @returns {DustUtxoState}
       */
      static deserialize(raw) {
        const ret = wasm.dustutxostate_deserialize(raw);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _DustUtxoState.__wrap(ret[0]);
      }
      constructor() {
        const ret = wasm.dustutxostate_new();
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        DustUtxoStateFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {Uint8Array}
       */
      serialize() {
        const ret = wasm.dustutxostate_serialize(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.dustutxostate_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) DustUtxoState.prototype[Symbol.dispose] = DustUtxoState.prototype.free;
    EncryptionSecretKey = class _EncryptionSecretKey {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_EncryptionSecretKey.prototype);
        obj.__wbg_ptr = ptr;
        EncryptionSecretKeyFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        EncryptionSecretKeyFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_encryptionsecretkey_free(ptr, 0);
      }
      clear() {
        wasm.encryptionsecretkey_clear(this.__wbg_ptr);
      }
      /**
       * @param {Uint8Array} raw
       * @returns {EncryptionSecretKey}
       */
      static deserialize(raw) {
        const ret = wasm.encryptionsecretkey_deserialize(raw);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _EncryptionSecretKey.__wrap(ret[0]);
      }
      constructor() {
        const ret = wasm.encryptionsecretkey_new();
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        EncryptionSecretKeyFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {string}
       */
      public_key() {
        let deferred2_0;
        let deferred2_1;
        try {
          const ret = wasm.encryptionsecretkey_public_key(this.__wbg_ptr);
          var ptr1 = ret[0];
          var len1 = ret[1];
          if (ret[3]) {
            ptr1 = 0;
            len1 = 0;
            throw takeFromExternrefTable0(ret[2]);
          }
          deferred2_0 = ptr1;
          deferred2_1 = len1;
          return getStringFromWasm0(ptr1, len1);
        } finally {
          wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
        }
      }
      /**
       * @param {Uint8Array} raw
       * @returns {EncryptionSecretKey}
       */
      static taggedDeserialize(raw) {
        const ret = wasm.encryptionsecretkey_taggedDeserialize(raw);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _EncryptionSecretKey.__wrap(ret[0]);
      }
      /**
       * @param {ZswapOffer} offer
       * @returns {boolean}
       */
      test(offer) {
        _assertClass(offer, ZswapOffer);
        const ret = wasm.encryptionsecretkey_test(this.__wbg_ptr, offer.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return ret[0] !== 0;
      }
      /**
       * @returns {Uint8Array}
       */
      yesIKnowTheSecurityImplicationsOfThis_serialize() {
        const ret = wasm.encryptionsecretkey_yesIKnowTheSecurityImplicationsOfThis_serialize(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @returns {Uint8Array}
       */
      yesIKnowTheSecurityImplicationsOfThis_taggedSerialize() {
        const ret = wasm.encryptionsecretkey_yesIKnowTheSecurityImplicationsOfThis_taggedSerialize(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
    };
    if (Symbol.dispose) EncryptionSecretKey.prototype[Symbol.dispose] = EncryptionSecretKey.prototype.free;
    Event = class _Event {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_Event.prototype);
        obj.__wbg_ptr = ptr;
        EventFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      static __unwrap(jsValue) {
        if (!(jsValue instanceof _Event)) {
          return 0;
        }
        return jsValue.__destroy_into_raw();
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        EventFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_event_free(ptr, 0);
      }
      /**
       * @returns {any}
       */
      get content() {
        const ret = wasm.event_content(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {Uint8Array} raw
       * @returns {Event}
       */
      static deserialize(raw) {
        const ret = wasm.event_deserialize(raw);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _Event.__wrap(ret[0]);
      }
      constructor() {
        const ret = wasm.event_new();
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        EventFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {Uint8Array}
       */
      serialize() {
        const ret = wasm.event_serialize(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @returns {any}
       */
      get source() {
        const ret = wasm.event_source(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.event_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) Event.prototype[Symbol.dispose] = Event.prototype.free;
    Intent = class _Intent {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_Intent.prototype);
        obj.__wbg_ptr = ptr;
        IntentFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        IntentFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_intent_free(ptr, 0);
      }
      /**
       * @returns {any[]}
       */
      get actions() {
        const ret = wasm.intent_actions(this.__wbg_ptr);
        var v1 = getArrayJsValueFromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
      }
      /**
       * @param {ContractCallPrototype} call
       * @returns {Intent}
       */
      addCall(call) {
        _assertClass(call, ContractCallPrototype);
        const ret = wasm.intent_addCall(this.__wbg_ptr, call.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _Intent.__wrap(ret[0]);
      }
      /**
       * @param {ContractDeploy} deploy
       * @returns {Intent}
       */
      addDeploy(deploy) {
        _assertClass(deploy, ContractDeploy);
        const ret = wasm.intent_addDeploy(this.__wbg_ptr, deploy.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _Intent.__wrap(ret[0]);
      }
      /**
       * @param {MaintenanceUpdate} update
       * @returns {Intent}
       */
      addMaintenanceUpdate(update) {
        _assertClass(update, MaintenanceUpdate);
        const ret = wasm.intent_addMaintenanceUpdate(this.__wbg_ptr, update.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _Intent.__wrap(ret[0]);
      }
      /**
       * @param {number} segment_id
       * @returns {Intent}
       */
      bind(segment_id) {
        const ret = wasm.intent_bind(this.__wbg_ptr, segment_id);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _Intent.__wrap(ret[0]);
      }
      /**
       * @returns {any}
       */
      get binding() {
        const ret = wasm.intent_binding(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      constructor() {
        const ret = wasm.intent_construct();
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        IntentFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @param {string} signature_marker
       * @param {string} proof_marker
       * @param {string} binding_marker
       * @param {Uint8Array} raw
       * @returns {Intent}
       */
      static deserialize(signature_marker, proof_marker, binding_marker, raw) {
        const ptr0 = passStringToWasm0(signature_marker, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(proof_marker, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passStringToWasm0(binding_marker, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.intent_deserialize(ptr0, len0, ptr1, len1, ptr2, len2, raw);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _Intent.__wrap(ret[0]);
      }
      /**
       * @returns {any}
       */
      get dustActions() {
        const ret = wasm.intent_dustActions(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @returns {Intent}
       */
      eraseProofs() {
        const ret = wasm.intent_eraseProofs(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _Intent.__wrap(ret[0]);
      }
      /**
       * @returns {Intent}
       */
      eraseSignatures() {
        const ret = wasm.intent_eraseSignatures(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _Intent.__wrap(ret[0]);
      }
      /**
       * @returns {UnshieldedOffer | undefined}
       */
      get fallibleUnshieldedOffer() {
        const ret = wasm.intent_fallibleUnshieldedOffer(this.__wbg_ptr);
        return ret === 0 ? void 0 : UnshieldedOffer.__wrap(ret);
      }
      /**
       * @returns {UnshieldedOffer | undefined}
       */
      get guaranteedUnshieldedOffer() {
        const ret = wasm.intent_guaranteedUnshieldedOffer(this.__wbg_ptr);
        return ret === 0 ? void 0 : UnshieldedOffer.__wrap(ret);
      }
      /**
       * @returns {boolean}
       */
      has_contract_deployments() {
        const ret = wasm.intent_has_contract_deployments(this.__wbg_ptr);
        return ret !== 0;
      }
      /**
       * @returns {boolean}
       */
      has_fallible_offers() {
        const ret = wasm.intent_has_fallible_offers(this.__wbg_ptr);
        return ret !== 0;
      }
      /**
       * @returns {boolean}
       */
      has_fallible_transcripts() {
        const ret = wasm.intent_has_fallible_transcripts(this.__wbg_ptr);
        return ret !== 0;
      }
      /**
       * @param {number} segment_id
       * @returns {string}
       */
      intentHash(segment_id) {
        let deferred2_0;
        let deferred2_1;
        try {
          const ret = wasm.intent_intentHash(this.__wbg_ptr, segment_id);
          var ptr1 = ret[0];
          var len1 = ret[1];
          if (ret[3]) {
            ptr1 = 0;
            len1 = 0;
            throw takeFromExternrefTable0(ret[2]);
          }
          deferred2_0 = ptr1;
          deferred2_1 = len1;
          return getStringFromWasm0(ptr1, len1);
        } finally {
          wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
        }
      }
      /**
       * @param {Date} ttl
       * @returns {Intent}
       */
      static new(ttl) {
        const ret = wasm.intent_new(ttl);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _Intent.__wrap(ret[0]);
      }
      /**
       * @returns {Uint8Array}
       */
      serialize() {
        const ret = wasm.intent_serialize(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {any[]} actions
       */
      set actions(actions) {
        const ptr0 = passArrayJsValueToWasm0(actions, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.intent_set_actions(this.__wbg_ptr, ptr0, len0);
        if (ret[1]) {
          throw takeFromExternrefTable0(ret[0]);
        }
      }
      /**
       * @param {any} dust_actions
       */
      set dustActions(dust_actions) {
        const ret = wasm.intent_set_dustActions(this.__wbg_ptr, dust_actions);
        if (ret[1]) {
          throw takeFromExternrefTable0(ret[0]);
        }
      }
      /**
       * @param {any} offer
       */
      set fallibleUnshieldedOffer(offer) {
        const ret = wasm.intent_set_fallibleUnshieldedOffer(this.__wbg_ptr, offer);
        if (ret[1]) {
          throw takeFromExternrefTable0(ret[0]);
        }
      }
      /**
       * @param {any} offer
       */
      set guaranteedUnshieldedOffer(offer) {
        const ret = wasm.intent_set_guaranteedUnshieldedOffer(this.__wbg_ptr, offer);
        if (ret[1]) {
          throw takeFromExternrefTable0(ret[0]);
        }
      }
      /**
       * @param {Date} ttl
       */
      set ttl(ttl) {
        wasm.intent_set_ttl(this.__wbg_ptr, ttl);
      }
      /**
       * @param {number} segment_id
       * @returns {Uint8Array}
       */
      signatureData(segment_id) {
        const ret = wasm.intent_signatureData(this.__wbg_ptr, segment_id);
        return ret;
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.intent_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
      /**
       * @returns {Date}
       */
      get ttl() {
        const ret = wasm.intent_ttl(this.__wbg_ptr);
        return ret;
      }
    };
    if (Symbol.dispose) Intent.prototype[Symbol.dispose] = Intent.prototype.free;
    IntoUnderlyingByteSource = class {
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        IntoUnderlyingByteSourceFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_intounderlyingbytesource_free(ptr, 0);
      }
      /**
       * @returns {number}
       */
      get autoAllocateChunkSize() {
        const ret = wasm.intounderlyingbytesource_autoAllocateChunkSize(this.__wbg_ptr);
        return ret >>> 0;
      }
      cancel() {
        const ptr = this.__destroy_into_raw();
        wasm.intounderlyingbytesource_cancel(ptr);
      }
      /**
       * @param {ReadableByteStreamController} controller
       * @returns {Promise<any>}
       */
      pull(controller) {
        const ret = wasm.intounderlyingbytesource_pull(this.__wbg_ptr, controller);
        return ret;
      }
      /**
       * @param {ReadableByteStreamController} controller
       */
      start(controller) {
        wasm.intounderlyingbytesource_start(this.__wbg_ptr, controller);
      }
      /**
       * @returns {ReadableStreamType}
       */
      get type() {
        const ret = wasm.intounderlyingbytesource_type(this.__wbg_ptr);
        return __wbindgen_enum_ReadableStreamType[ret];
      }
    };
    if (Symbol.dispose) IntoUnderlyingByteSource.prototype[Symbol.dispose] = IntoUnderlyingByteSource.prototype.free;
    IntoUnderlyingSink = class {
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        IntoUnderlyingSinkFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_intounderlyingsink_free(ptr, 0);
      }
      /**
       * @param {any} reason
       * @returns {Promise<any>}
       */
      abort(reason) {
        const ptr = this.__destroy_into_raw();
        const ret = wasm.intounderlyingsink_abort(ptr, reason);
        return ret;
      }
      /**
       * @returns {Promise<any>}
       */
      close() {
        const ptr = this.__destroy_into_raw();
        const ret = wasm.intounderlyingsink_close(ptr);
        return ret;
      }
      /**
       * @param {any} chunk
       * @returns {Promise<any>}
       */
      write(chunk) {
        const ret = wasm.intounderlyingsink_write(this.__wbg_ptr, chunk);
        return ret;
      }
    };
    if (Symbol.dispose) IntoUnderlyingSink.prototype[Symbol.dispose] = IntoUnderlyingSink.prototype.free;
    IntoUnderlyingSource = class {
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        IntoUnderlyingSourceFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_intounderlyingsource_free(ptr, 0);
      }
      cancel() {
        const ptr = this.__destroy_into_raw();
        wasm.intounderlyingsource_cancel(ptr);
      }
      /**
       * @param {ReadableStreamDefaultController} controller
       * @returns {Promise<any>}
       */
      pull(controller) {
        const ret = wasm.intounderlyingsource_pull(this.__wbg_ptr, controller);
        return ret;
      }
    };
    if (Symbol.dispose) IntoUnderlyingSource.prototype[Symbol.dispose] = IntoUnderlyingSource.prototype.free;
    IrInsert = class _IrInsert {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_IrInsert.prototype);
        obj.__wbg_ptr = ptr;
        IrInsertFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        IrInsertFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_irinsert_free(ptr, 0);
      }
      /**
       * @returns {Uint8Array}
       */
      get ir() {
        const ret = wasm.irinsert_ir(this.__wbg_ptr);
        return ret;
      }
      /**
       * @param {any} operation
       * @param {Uint8Array} vk
       */
      constructor(operation, vk) {
        const ret = wasm.irinsert_new(operation, vk);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        IrInsertFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {any}
       */
      get operation() {
        const ret = wasm.irinsert_operation(this.__wbg_ptr);
        return ret;
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.irinsert_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) IrInsert.prototype[Symbol.dispose] = IrInsert.prototype.free;
    IrRemove = class _IrRemove {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_IrRemove.prototype);
        obj.__wbg_ptr = ptr;
        IrRemoveFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        IrRemoveFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_irremove_free(ptr, 0);
      }
      /**
       * @param {any} operation
       */
      constructor(operation) {
        const ret = wasm.irremove_new(operation);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        IrRemoveFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {any}
       */
      get operation() {
        const ret = wasm.irremove_operation(this.__wbg_ptr);
        return ret;
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.irremove_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) IrRemove.prototype[Symbol.dispose] = IrRemove.prototype.free;
    LedgerParameters = class _LedgerParameters {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_LedgerParameters.prototype);
        obj.__wbg_ptr = ptr;
        LedgerParametersFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        LedgerParametersFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_ledgerparameters_free(ptr, 0);
      }
      /**
       * @param {Uint8Array} raw
       * @returns {LedgerParameters}
       */
      static deserialize(raw) {
        const ret = wasm.ledgerparameters_deserialize(raw);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _LedgerParameters.__wrap(ret[0]);
      }
      /**
       * @returns {DustParameters}
       */
      get dust() {
        const ret = wasm.ledgerparameters_dust(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return DustParameters.__wrap(ret[0]);
      }
      /**
       * @returns {any}
       */
      get feePrices() {
        const ret = wasm.ledgerparameters_feePrices(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @returns {LedgerParameters}
       */
      static initialParameters() {
        const ret = wasm.ledgerparameters_initialParameters();
        return _LedgerParameters.__wrap(ret);
      }
      /**
       * @returns {number}
       */
      maxPriceAdjustment() {
        const ret = wasm.ledgerparameters_maxPriceAdjustment(this.__wbg_ptr);
        return ret;
      }
      constructor() {
        const ret = wasm.ledgerparameters_new();
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        LedgerParametersFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @param {any} fullness
       * @returns {any}
       */
      normalizeFullness(fullness) {
        const ret = wasm.ledgerparameters_normalizeFullness(this.__wbg_ptr, fullness);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @returns {Uint8Array}
       */
      serialize() {
        const ret = wasm.ledgerparameters_serialize(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.ledgerparameters_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
      /**
       * @returns {TransactionCostModel}
       */
      get transactionCostModel() {
        const ret = wasm.ledgerparameters_transactionCostModel(this.__wbg_ptr);
        return TransactionCostModel.__wrap(ret);
      }
    };
    if (Symbol.dispose) LedgerParameters.prototype[Symbol.dispose] = LedgerParameters.prototype.free;
    LedgerState = class _LedgerState {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_LedgerState.prototype);
        obj.__wbg_ptr = ptr;
        LedgerStateFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        LedgerStateFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_ledgerstate_free(ptr, 0);
      }
      /**
       * @param {VerifiedTransaction} transaction
       * @param {TransactionContext} context
       * @returns {any}
       */
      apply(transaction, context) {
        _assertClass(transaction, VerifiedTransaction);
        _assertClass(context, TransactionContext);
        const ret = wasm.ledgerstate_apply(this.__wbg_ptr, transaction.__wbg_ptr, context.__wbg_ptr);
        return ret;
      }
      /**
       * @param {SystemTransaction} tx
       * @param {Date} tblock
       * @returns {Array<any>}
       */
      applySystemTx(tx, tblock) {
        _assertClass(tx, SystemTransaction);
        const ret = wasm.ledgerstate_applySystemTx(this.__wbg_ptr, tx.__wbg_ptr, tblock);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {string} network_id
       * @returns {LedgerState}
       */
      static blank(network_id) {
        const ptr0 = passStringToWasm0(network_id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.ledgerstate_blank(ptr0, len0);
        return _LedgerState.__wrap(ret);
      }
      /**
       * @returns {bigint}
       */
      get blockRewardPool() {
        const ret = wasm.ledgerstate_block_reward_pool(this.__wbg_ptr);
        return ret;
      }
      /**
       * @param {string} recipient
       * @returns {bigint}
       */
      bridgeReceiving(recipient) {
        const ptr0 = passStringToWasm0(recipient, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.ledgerstate_bridgeReceiving(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {Uint8Array} raw
       * @returns {LedgerState}
       */
      static deserialize(raw) {
        const ret = wasm.ledgerstate_deserialize(raw);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _LedgerState.__wrap(ret[0]);
      }
      /**
       * @returns {DustState}
       */
      get dust() {
        const ret = wasm.ledgerstate_dust(this.__wbg_ptr);
        return DustState.__wrap(ret);
      }
      /**
       * @param {string} address
       * @returns {ContractState | undefined}
       */
      index(address) {
        const ptr0 = passStringToWasm0(address, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.ledgerstate_index(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return ret[0] === 0 ? void 0 : ContractState.__wrap(ret[0]);
      }
      /**
       * @returns {bigint}
       */
      get lockedPool() {
        const ret = wasm.ledgerstate_locked_pool(this.__wbg_ptr);
        return ret;
      }
      /**
       * @param {string} network_id
       * @param {ZswapChainState} zswap
       */
      constructor(network_id, zswap) {
        const ptr0 = passStringToWasm0(network_id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        _assertClass(zswap, ZswapChainState);
        const ret = wasm.ledgerstate_new(ptr0, len0, zswap.__wbg_ptr);
        this.__wbg_ptr = ret >>> 0;
        LedgerStateFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {LedgerParameters}
       */
      get parameters() {
        const ret = wasm.ledgerstate_parameters(this.__wbg_ptr);
        return LedgerParameters.__wrap(ret);
      }
      /**
       * @param {Date} tblock
       * @param {any} detailed_fullness
       * @param {any} overall_fullness
       * @returns {LedgerState}
       */
      postBlockUpdate(tblock, detailed_fullness, overall_fullness) {
        const ret = wasm.ledgerstate_postBlockUpdate(this.__wbg_ptr, tblock, detailed_fullness, overall_fullness);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _LedgerState.__wrap(ret[0]);
      }
      /**
       * @returns {bigint}
       */
      get reservePool() {
        const ret = wasm.ledgerstate_reserve_pool(this.__wbg_ptr);
        return ret;
      }
      /**
       * @returns {Uint8Array}
       */
      serialize() {
        const ret = wasm.ledgerstate_serialize(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {LedgerParameters} params
       */
      set parameters(params) {
        _assertClass(params, LedgerParameters);
        wasm.ledgerstate_set_parameters(this.__wbg_ptr, params.__wbg_ptr);
      }
      /**
       * @param {string} user_address
       * @param {bigint} amount
       * @param {Date} tblock
       * @returns {LedgerState}
       */
      testingDistributeNight(user_address, amount, tblock) {
        const ptr0 = passStringToWasm0(user_address, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.ledgerstate_testingDistributeNight(this.__wbg_ptr, ptr0, len0, amount, tblock);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _LedgerState.__wrap(ret[0]);
      }
      /**
       * @param {string} network_id
       * @param {bigint} locked_pool
       * @param {bigint} reserve_pool
       * @param {bigint} treasury
       * @returns {LedgerState}
       */
      static testingFromGenesis(network_id, locked_pool, reserve_pool, treasury) {
        const ptr0 = passStringToWasm0(network_id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.ledgerstate_testingFromGenesis(ptr0, len0, locked_pool, reserve_pool, treasury);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _LedgerState.__wrap(ret[0]);
      }
      /**
       * @param {bigint} amount
       * @param {Date} tblock
       * @returns {LedgerState}
       */
      testingUnlockToReserve(amount, tblock) {
        const ret = wasm.ledgerstate_testingUnlockToReserve(this.__wbg_ptr, amount, tblock);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _LedgerState.__wrap(ret[0]);
      }
      /**
       * @param {bigint} amount
       * @param {Date} tblock
       * @returns {LedgerState}
       */
      testingUnlockToTreasury(amount, tblock) {
        const ret = wasm.ledgerstate_testingUnlockToTreasury(this.__wbg_ptr, amount, tblock);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _LedgerState.__wrap(ret[0]);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.ledgerstate_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
      /**
       * @param {any} token_type
       * @returns {bigint}
       */
      treasuryBalance(token_type) {
        const ret = wasm.ledgerstate_treasuryBalance(this.__wbg_ptr, token_type);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {string} recipient
       * @returns {bigint}
       */
      unclaimedBlockRewards(recipient) {
        const ptr0 = passStringToWasm0(recipient, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.ledgerstate_unclaimedBlockRewards(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {string} address
       * @param {ChargedState} state
       * @param {Map<any, any>} balances_map
       * @returns {LedgerState}
       */
      updateIndex(address, state, balances_map) {
        const ptr0 = passStringToWasm0(address, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        _assertClass(state, ChargedState);
        const ret = wasm.ledgerstate_updateIndex(this.__wbg_ptr, ptr0, len0, state.__wbg_ptr, balances_map);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _LedgerState.__wrap(ret[0]);
      }
      /**
       * @returns {UtxoState}
       */
      get utxo() {
        const ret = wasm.ledgerstate_utxo(this.__wbg_ptr);
        return UtxoState.__wrap(ret);
      }
      /**
       * @returns {ZswapChainState}
       */
      get zswap() {
        const ret = wasm.ledgerstate_zswap(this.__wbg_ptr);
        return ZswapChainState.__wrap(ret);
      }
    };
    if (Symbol.dispose) LedgerState.prototype[Symbol.dispose] = LedgerState.prototype.free;
    MaintenanceUpdate = class _MaintenanceUpdate {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_MaintenanceUpdate.prototype);
        obj.__wbg_ptr = ptr;
        MaintenanceUpdateFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        MaintenanceUpdateFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_maintenanceupdate_free(ptr, 0);
      }
      /**
       * @param {bigint} idx
       * @param {any} signature
       * @returns {MaintenanceUpdate}
       */
      addSignature(idx, signature) {
        const ret = wasm.maintenanceupdate_addSignature(this.__wbg_ptr, idx, signature);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _MaintenanceUpdate.__wrap(ret[0]);
      }
      /**
       * @returns {string}
       */
      get address() {
        let deferred2_0;
        let deferred2_1;
        try {
          const ret = wasm.maintenanceupdate_address(this.__wbg_ptr);
          var ptr1 = ret[0];
          var len1 = ret[1];
          if (ret[3]) {
            ptr1 = 0;
            len1 = 0;
            throw takeFromExternrefTable0(ret[2]);
          }
          deferred2_0 = ptr1;
          deferred2_1 = len1;
          return getStringFromWasm0(ptr1, len1);
        } finally {
          wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
        }
      }
      /**
       * @returns {bigint}
       */
      get counter() {
        const ret = wasm.maintenanceupdate_counter(this.__wbg_ptr);
        return BigInt.asUintN(64, ret);
      }
      /**
       * @returns {Uint8Array}
       */
      get dataToSign() {
        const ret = wasm.maintenanceupdate_data_to_sign(this.__wbg_ptr);
        return ret;
      }
      /**
       * @param {string} address
       * @param {any[]} updates
       * @param {bigint} counter
       */
      constructor(address, updates, counter) {
        const ptr0 = passStringToWasm0(address, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayJsValueToWasm0(updates, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.maintenanceupdate_new(ptr0, len0, ptr1, len1, counter);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        MaintenanceUpdateFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {any[]}
       */
      get signatures() {
        const ret = wasm.maintenanceupdate_signatures(this.__wbg_ptr);
        if (ret[3]) {
          throw takeFromExternrefTable0(ret[2]);
        }
        var v1 = getArrayJsValueFromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.maintenanceupdate_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
      /**
       * @returns {any[]}
       */
      get updates() {
        const ret = wasm.maintenanceupdate_updates(this.__wbg_ptr);
        var v1 = getArrayJsValueFromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
      }
    };
    if (Symbol.dispose) MaintenanceUpdate.prototype[Symbol.dispose] = MaintenanceUpdate.prototype.free;
    MerkleTreeCollapsedUpdate = class _MerkleTreeCollapsedUpdate {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_MerkleTreeCollapsedUpdate.prototype);
        obj.__wbg_ptr = ptr;
        MerkleTreeCollapsedUpdateFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        MerkleTreeCollapsedUpdateFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_merkletreecollapsedupdate_free(ptr, 0);
      }
      /**
       * @param {Uint8Array} raw
       * @returns {MerkleTreeCollapsedUpdate}
       */
      static deserialize(raw) {
        const ret = wasm.merkletreecollapsedupdate_deserialize(raw);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _MerkleTreeCollapsedUpdate.__wrap(ret[0]);
      }
      /**
       * @param {ZswapChainState} state
       * @param {bigint} start
       * @param {bigint} end
       */
      constructor(state, start, end) {
        _assertClass(state, ZswapChainState);
        const ret = wasm.merkletreecollapsedupdate_new(state.__wbg_ptr, start, end);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        MerkleTreeCollapsedUpdateFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {Uint8Array}
       */
      serialize() {
        const ret = wasm.merkletreecollapsedupdate_serialize(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.merkletreecollapsedupdate_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) MerkleTreeCollapsedUpdate.prototype[Symbol.dispose] = MerkleTreeCollapsedUpdate.prototype.free;
    NoBinding = class _NoBinding {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_NoBinding.prototype);
        obj.__wbg_ptr = ptr;
        NoBindingFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        NoBindingFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_nobinding_free(ptr, 0);
      }
      /**
       * @param {Uint8Array} raw
       * @returns {NoBinding}
       */
      static deserialize(raw) {
        const ret = wasm.nobinding_deserialize(raw);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _NoBinding.__wrap(ret[0]);
      }
      /**
       * @returns {string}
       */
      get instance() {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.nobinding_instance(this.__wbg_ptr);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
      /**
       * @param {string} binding
       */
      constructor(binding) {
        const ptr0 = passStringToWasm0(binding, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.nobinding_new(ptr0, len0);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        NoBindingFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {Uint8Array}
       */
      serialize() {
        const ret = wasm.nobinding_serialize(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.nobinding_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) NoBinding.prototype[Symbol.dispose] = NoBinding.prototype.free;
    NoProof = class _NoProof {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_NoProof.prototype);
        obj.__wbg_ptr = ptr;
        NoProofFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        NoProofFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_noproof_free(ptr, 0);
      }
      /**
       * @returns {string}
       */
      get instance() {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.noproof_instance(this.__wbg_ptr);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
      constructor() {
        const ret = wasm.noproof_new();
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        NoProofFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @param {boolean | null} [_compact]
       * @returns {string}
       */
      toString(_compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.noproof_toString(this.__wbg_ptr, isLikeNone(_compact) ? 16777215 : _compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) NoProof.prototype[Symbol.dispose] = NoProof.prototype.free;
    PreBinding = class _PreBinding {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_PreBinding.prototype);
        obj.__wbg_ptr = ptr;
        PreBindingFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        PreBindingFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_prebinding_free(ptr, 0);
      }
      /**
       * @param {Uint8Array} raw
       * @returns {PreBinding}
       */
      static deserialize(raw) {
        const ret = wasm.prebinding_deserialize(raw);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _PreBinding.__wrap(ret[0]);
      }
      /**
       * @returns {string}
       */
      get instance() {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.prebinding_instance(this.__wbg_ptr);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
      /**
       * @param {string} binding
       */
      constructor(binding) {
        const ptr0 = passStringToWasm0(binding, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.prebinding_new(ptr0, len0);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        PreBindingFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {Uint8Array}
       */
      serialize() {
        const ret = wasm.prebinding_serialize(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.prebinding_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) PreBinding.prototype[Symbol.dispose] = PreBinding.prototype.free;
    PrePartitionContractCall = class {
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        PrePartitionContractCallFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_prepartitioncontractcall_free(ptr, 0);
      }
      /**
       * @param {string} address
       * @param {any} entry_point
       * @param {ContractOperation} op
       * @param {PreTranscript} pre_transcript
       * @param {any[]} private_transcript_outputs
       * @param {any} input
       * @param {any} output
       * @param {string} communication_commitment_rand
       * @param {string} key_location
       */
      constructor(address, entry_point, op, pre_transcript, private_transcript_outputs, input, output, communication_commitment_rand, key_location) {
        const ptr0 = passStringToWasm0(address, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        _assertClass(op, ContractOperation);
        _assertClass(pre_transcript, PreTranscript);
        const ptr1 = passArrayJsValueToWasm0(private_transcript_outputs, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passStringToWasm0(communication_commitment_rand, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passStringToWasm0(key_location, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len3 = WASM_VECTOR_LEN;
        const ret = wasm.prepartitioncontractcall_new(ptr0, len0, entry_point, op.__wbg_ptr, pre_transcript.__wbg_ptr, ptr1, len1, input, output, ptr2, len2, ptr3, len3);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        PrePartitionContractCallFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.prepartitioncontractcall_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) PrePartitionContractCall.prototype[Symbol.dispose] = PrePartitionContractCall.prototype.free;
    PreProof = class _PreProof {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_PreProof.prototype);
        obj.__wbg_ptr = ptr;
        PreProofFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        PreProofFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_preproof_free(ptr, 0);
      }
      /**
       * @param {Uint8Array} raw
       * @returns {PreProof}
       */
      static deserialize(raw) {
        const ret = wasm.preproof_deserialize(raw);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _PreProof.__wrap(ret[0]);
      }
      /**
       * @returns {string}
       */
      get instance() {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.preproof_instance(this.__wbg_ptr);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
      /**
       * @param {string} data
       */
      constructor(data) {
        const ptr0 = passStringToWasm0(data, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.preproof_new(ptr0, len0);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        PreProofFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {Uint8Array}
       */
      serialize() {
        const ret = wasm.preproof_serialize(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.preproof_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) PreProof.prototype[Symbol.dispose] = PreProof.prototype.free;
    PreTranscript = class {
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        PreTranscriptFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_pretranscript_free(ptr, 0);
      }
      /**
       * @param {QueryContext} context
       * @param {any} program
       * @param {any} comm_comm
       */
      constructor(context, program, comm_comm) {
        _assertClass(context, QueryContext);
        const ret = wasm.pretranscript_new(context.__wbg_ptr, program, comm_comm);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        PreTranscriptFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.pretranscript_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) PreTranscript.prototype[Symbol.dispose] = PreTranscript.prototype.free;
    Proof = class _Proof {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_Proof.prototype);
        obj.__wbg_ptr = ptr;
        ProofFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ProofFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_proof_free(ptr, 0);
      }
      /**
       * @param {Uint8Array} raw
       * @returns {Proof}
       */
      static deserialize(raw) {
        const ret = wasm.proof_deserialize(raw);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _Proof.__wrap(ret[0]);
      }
      /**
       * @returns {string}
       */
      get instance() {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.proof_instance(this.__wbg_ptr);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
      /**
       * @param {string} data
       */
      constructor(data) {
        const ptr0 = passStringToWasm0(data, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.proof_new(ptr0, len0);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        ProofFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {Uint8Array}
       */
      serialize() {
        const ret = wasm.proof_serialize(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.proof_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) Proof.prototype[Symbol.dispose] = Proof.prototype.free;
    QueryContext = class _QueryContext {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_QueryContext.prototype);
        obj.__wbg_ptr = ptr;
        QueryContextFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        QueryContextFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_querycontext_free(ptr, 0);
      }
      /**
       * @returns {string}
       */
      get address() {
        let deferred2_0;
        let deferred2_1;
        try {
          const ret = wasm.querycontext_address(this.__wbg_ptr);
          var ptr1 = ret[0];
          var len1 = ret[1];
          if (ret[3]) {
            ptr1 = 0;
            len1 = 0;
            throw takeFromExternrefTable0(ret[2]);
          }
          deferred2_0 = ptr1;
          deferred2_1 = len1;
          return getStringFromWasm0(ptr1, len1);
        } finally {
          wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
        }
      }
      /**
       * @returns {any}
       */
      get block() {
        const ret = wasm.querycontext_block(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @returns {any}
       */
      get comIndices() {
        const ret = wasm.querycontext_com_indices(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @returns {any}
       */
      get effects() {
        const ret = wasm.querycontext_effects(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {string} comm
       * @param {bigint} index
       * @returns {QueryContext}
       */
      insertCommitment(comm, index) {
        const ptr0 = passStringToWasm0(comm, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.querycontext_insertCommitment(this.__wbg_ptr, ptr0, len0, index);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _QueryContext.__wrap(ret[0]);
      }
      /**
       * @param {ChargedState} state
       * @param {string} address
       */
      constructor(state, address) {
        _assertClass(state, ChargedState);
        const ptr0 = passStringToWasm0(address, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.querycontext_new(state.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        QueryContextFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @param {any} coin
       * @returns {any}
       */
      qualify(coin) {
        const ret = wasm.querycontext_qualify(this.__wbg_ptr, coin);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {any} ops
       * @param {CostModel} cost_model
       * @param {any} gas_limit
       * @returns {QueryResults}
       */
      query(ops, cost_model, gas_limit) {
        _assertClass(cost_model, CostModel);
        const ret = wasm.querycontext_query(this.__wbg_ptr, ops, cost_model.__wbg_ptr, gas_limit);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return QueryResults.__wrap(ret[0]);
      }
      /**
       * @param {any} transcript
       * @param {CostModel} cost_model
       * @returns {QueryContext}
       */
      runTranscript(transcript, cost_model) {
        _assertClass(cost_model, CostModel);
        const ret = wasm.querycontext_runTranscript(this.__wbg_ptr, transcript, cost_model.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _QueryContext.__wrap(ret[0]);
      }
      /**
       * @param {any} block
       */
      set block(block) {
        const ret = wasm.querycontext_set_block(this.__wbg_ptr, block);
        if (ret[1]) {
          throw takeFromExternrefTable0(ret[0]);
        }
      }
      /**
       * @param {any} effects
       */
      set effects(effects) {
        const ret = wasm.querycontext_set_effects(this.__wbg_ptr, effects);
        if (ret[1]) {
          throw takeFromExternrefTable0(ret[0]);
        }
      }
      /**
       * @returns {ChargedState}
       */
      get state() {
        const ret = wasm.querycontext_state(this.__wbg_ptr);
        return ChargedState.__wrap(ret);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.querycontext_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
      /**
       * @returns {VmStack}
       */
      toVmStack() {
        const ret = wasm.querycontext_toVmStack(this.__wbg_ptr);
        return VmStack.__wrap(ret);
      }
    };
    if (Symbol.dispose) QueryContext.prototype[Symbol.dispose] = QueryContext.prototype.free;
    QueryResults = class _QueryResults {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_QueryResults.prototype);
        obj.__wbg_ptr = ptr;
        QueryResultsFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        QueryResultsFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_queryresults_free(ptr, 0);
      }
      /**
       * @returns {QueryContext}
       */
      get context() {
        const ret = wasm.queryresults_context(this.__wbg_ptr);
        return QueryContext.__wrap(ret);
      }
      /**
       * @returns {any}
       */
      get events() {
        const ret = wasm.queryresults_events(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @returns {any}
       */
      get gasCost() {
        const ret = wasm.queryresults_gas_cost(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      constructor() {
        const ret = wasm.queryresults_new();
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        QueryResultsFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.queryresults_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) QueryResults.prototype[Symbol.dispose] = QueryResults.prototype.free;
    ReplaceAuthority = class _ReplaceAuthority {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_ReplaceAuthority.prototype);
        obj.__wbg_ptr = ptr;
        ReplaceAuthorityFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ReplaceAuthorityFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_replaceauthority_free(ptr, 0);
      }
      /**
       * @returns {ContractMaintenanceAuthority}
       */
      get authority() {
        const ret = wasm.replaceauthority_authority(this.__wbg_ptr);
        return ContractMaintenanceAuthority.__wrap(ret);
      }
      /**
       * @param {ContractMaintenanceAuthority} authority
       */
      constructor(authority) {
        _assertClass(authority, ContractMaintenanceAuthority);
        const ret = wasm.replaceauthority_new(authority.__wbg_ptr);
        this.__wbg_ptr = ret >>> 0;
        ReplaceAuthorityFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.replaceauthority_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) ReplaceAuthority.prototype[Symbol.dispose] = ReplaceAuthority.prototype.free;
    SignatureEnabled = class _SignatureEnabled {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_SignatureEnabled.prototype);
        obj.__wbg_ptr = ptr;
        SignatureEnabledFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        SignatureEnabledFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_signatureenabled_free(ptr, 0);
      }
      /**
       * @param {Uint8Array} raw
       * @returns {SignatureEnabled}
       */
      static deserialize(raw) {
        const ret = wasm.signatureenabled_deserialize(raw);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _SignatureEnabled.__wrap(ret[0]);
      }
      /**
       * @returns {string}
       */
      get instance() {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.signatureenabled_instance(this.__wbg_ptr);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
      /**
       * @param {any} signature
       */
      constructor(signature) {
        const ret = wasm.signatureenabled_new(signature);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        SignatureEnabledFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {Uint8Array}
       */
      serialize() {
        const ret = wasm.signatureenabled_serialize(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.signatureenabled_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
      /**
       * @returns {any}
       */
      get value() {
        const ret = wasm.signatureenabled_value(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
    };
    if (Symbol.dispose) SignatureEnabled.prototype[Symbol.dispose] = SignatureEnabled.prototype.free;
    SignatureErased = class _SignatureErased {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_SignatureErased.prototype);
        obj.__wbg_ptr = ptr;
        SignatureErasedFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        SignatureErasedFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_signatureerased_free(ptr, 0);
      }
      /**
       * @returns {string}
       */
      get instance() {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.signatureerased_instance(this.__wbg_ptr);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
      constructor() {
        const ret = wasm.signatureerased_new();
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        SignatureErasedFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @param {boolean | null} [_compact]
       * @returns {string}
       */
      toString(_compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.signatureerased_toString(this.__wbg_ptr, isLikeNone(_compact) ? 16777215 : _compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) SignatureErased.prototype[Symbol.dispose] = SignatureErased.prototype.free;
    StateBoundedMerkleTree = class _StateBoundedMerkleTree {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_StateBoundedMerkleTree.prototype);
        obj.__wbg_ptr = ptr;
        StateBoundedMerkleTreeFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        StateBoundedMerkleTreeFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_stateboundedmerkletree_free(ptr, 0);
      }
      /**
       * @param {number} height
       */
      constructor(height) {
        const ret = wasm.stateboundedmerkletree_blank(height);
        this.__wbg_ptr = ret >>> 0;
        StateBoundedMerkleTreeFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @param {bigint} start
       * @param {bigint} end
       * @returns {StateBoundedMerkleTree}
       */
      collapse(start, end) {
        const ret = wasm.stateboundedmerkletree_collapse(this.__wbg_ptr, start, end);
        return _StateBoundedMerkleTree.__wrap(ret);
      }
      /**
       * @param {any} leaf
       * @param {bigint | null} [index_start]
       * @param {bigint | null} [index_end]
       * @param {boolean | null} [already_hashed]
       * @returns {any}
       */
      findPathForLeaf(leaf2, index_start, index_end, already_hashed) {
        const ret = wasm.stateboundedmerkletree_findPathForLeaf(this.__wbg_ptr, leaf2, !isLikeNone(index_start), isLikeNone(index_start) ? BigInt(0) : index_start, !isLikeNone(index_end), isLikeNone(index_end) ? BigInt(0) : index_end, isLikeNone(already_hashed) ? 16777215 : already_hashed ? 1 : 0);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @returns {number}
       */
      get height() {
        const ret = wasm.stateboundedmerkletree_height(this.__wbg_ptr);
        return ret;
      }
      /**
       * @param {bigint} index
       * @param {any} leaf
       * @returns {any}
       */
      pathForLeaf(index, leaf2) {
        const ret = wasm.stateboundedmerkletree_pathForLeaf(this.__wbg_ptr, index, leaf2);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @returns {StateBoundedMerkleTree}
       */
      rehash() {
        const ret = wasm.stateboundedmerkletree_rehash(this.__wbg_ptr);
        return _StateBoundedMerkleTree.__wrap(ret);
      }
      /**
       * @returns {any}
       */
      root() {
        const ret = wasm.stateboundedmerkletree_root(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.stateboundedmerkletree_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
      /**
       * @param {bigint} index
       * @param {any} leaf
       * @returns {StateBoundedMerkleTree}
       */
      update(index, leaf2) {
        const ret = wasm.stateboundedmerkletree_update(this.__wbg_ptr, index, leaf2);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _StateBoundedMerkleTree.__wrap(ret[0]);
      }
    };
    if (Symbol.dispose) StateBoundedMerkleTree.prototype[Symbol.dispose] = StateBoundedMerkleTree.prototype.free;
    StateMap = class _StateMap {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_StateMap.prototype);
        obj.__wbg_ptr = ptr;
        StateMapFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        StateMapFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_statemap_free(ptr, 0);
      }
      /**
       * @param {any} key
       * @returns {StateValue | undefined}
       */
      get(key) {
        const ret = wasm.statemap_get(this.__wbg_ptr, key);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return ret[0] === 0 ? void 0 : StateValue.__wrap(ret[0]);
      }
      /**
       * @param {any} key
       * @param {StateValue} value
       * @returns {StateMap}
       */
      insert(key, value) {
        _assertClass(value, StateValue);
        const ret = wasm.statemap_insert(this.__wbg_ptr, key, value.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _StateMap.__wrap(ret[0]);
      }
      /**
       * @returns {any[]}
       */
      keys() {
        const ret = wasm.statemap_keys(this.__wbg_ptr);
        if (ret[3]) {
          throw takeFromExternrefTable0(ret[2]);
        }
        var v1 = getArrayJsValueFromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
      }
      constructor() {
        const ret = wasm.statemap_new();
        this.__wbg_ptr = ret >>> 0;
        StateMapFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @param {any} key
       * @returns {StateMap}
       */
      remove(key) {
        const ret = wasm.statemap_remove(this.__wbg_ptr, key);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _StateMap.__wrap(ret[0]);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.statemap_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) StateMap.prototype[Symbol.dispose] = StateMap.prototype.free;
    StateValue = class _StateValue {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_StateValue.prototype);
        obj.__wbg_ptr = ptr;
        StateValueFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        StateValueFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_statevalue_free(ptr, 0);
      }
      /**
       * @param {StateValue} value
       * @returns {StateValue}
       */
      arrayPush(value) {
        _assertClass(value, _StateValue);
        const ret = wasm.statevalue_arrayPush(this.__wbg_ptr, value.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _StateValue.__wrap(ret[0]);
      }
      /**
       * @returns {any[] | undefined}
       */
      asArray() {
        const ret = wasm.statevalue_asArray(this.__wbg_ptr);
        if (ret[3]) {
          throw takeFromExternrefTable0(ret[2]);
        }
        let v1;
        if (ret[0] !== 0) {
          v1 = getArrayJsValueFromWasm0(ret[0], ret[1]).slice();
          wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        }
        return v1;
      }
      /**
       * @returns {StateBoundedMerkleTree | undefined}
       */
      asBoundedMerkleTree() {
        const ret = wasm.statevalue_asBoundedMerkleTree(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return ret[0] === 0 ? void 0 : StateBoundedMerkleTree.__wrap(ret[0]);
      }
      /**
       * @returns {any}
       */
      asCell() {
        const ret = wasm.statevalue_asCell(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @returns {StateMap | undefined}
       */
      asMap() {
        const ret = wasm.statevalue_asMap(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return ret[0] === 0 ? void 0 : StateMap.__wrap(ret[0]);
      }
      /**
       * @param {any} value
       * @returns {StateValue}
       */
      static decode(value) {
        const ret = wasm.statevalue_decode(value);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _StateValue.__wrap(ret[0]);
      }
      /**
       * @returns {any}
       */
      encode() {
        const ret = wasm.statevalue_encode(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @returns {number}
       */
      logSize() {
        const ret = wasm.statevalue_logSize(this.__wbg_ptr);
        return ret >>> 0;
      }
      constructor() {
        const ret = wasm.statevalue_new();
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        StateValueFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {StateValue}
       */
      static newArray() {
        const ret = wasm.statevalue_newArray();
        return _StateValue.__wrap(ret);
      }
      /**
       * @param {StateBoundedMerkleTree} tree
       * @returns {StateValue}
       */
      static newBoundedMerkleTree(tree) {
        _assertClass(tree, StateBoundedMerkleTree);
        const ret = wasm.statevalue_newBoundedMerkleTree(tree.__wbg_ptr);
        return _StateValue.__wrap(ret);
      }
      /**
       * @param {any} value
       * @returns {StateValue}
       */
      static newCell(value) {
        const ret = wasm.statevalue_newCell(value);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _StateValue.__wrap(ret[0]);
      }
      /**
       * @param {StateMap} map
       * @returns {StateValue}
       */
      static newMap(map) {
        _assertClass(map, StateMap);
        const ret = wasm.statevalue_newMap(map.__wbg_ptr);
        return _StateValue.__wrap(ret);
      }
      /**
       * @returns {StateValue}
       */
      static newNull() {
        const ret = wasm.statevalue_newNull();
        return _StateValue.__wrap(ret);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.statevalue_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
      /**
       * @returns {string}
       */
      type() {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.statevalue_type(this.__wbg_ptr);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) StateValue.prototype[Symbol.dispose] = StateValue.prototype.free;
    SystemTransaction = class _SystemTransaction {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_SystemTransaction.prototype);
        obj.__wbg_ptr = ptr;
        SystemTransactionFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        SystemTransactionFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_systemtransaction_free(ptr, 0);
      }
      /**
       * @param {Uint8Array} raw
       * @returns {SystemTransaction}
       */
      static deserialize(raw) {
        const ret = wasm.systemtransaction_deserialize(raw);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _SystemTransaction.__wrap(ret[0]);
      }
      constructor() {
        const ret = wasm.systemtransaction_new();
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        SystemTransactionFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {Uint8Array}
       */
      serialize() {
        const ret = wasm.systemtransaction_serialize(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.systemtransaction_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) SystemTransaction.prototype[Symbol.dispose] = SystemTransaction.prototype.free;
    Transaction = class _Transaction {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_Transaction.prototype);
        obj.__wbg_ptr = ptr;
        TransactionFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        TransactionFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_transaction_free(ptr, 0);
      }
      /**
       * @param {any} segment
       * @param {Array<any>} calls
       * @param {LedgerParameters} params
       * @param {Date} ttl
       * @param {Array<any> | null | undefined} zswap_inputs
       * @param {Array<any> | null | undefined} zswap_outputs
       * @param {Array<any> | null | undefined} zswap_transient
       * @param {any} expected_tx_shape
       * @returns {Transaction}
       */
      addCalls(segment, calls, params, ttl, zswap_inputs, zswap_outputs, zswap_transient, expected_tx_shape) {
        _assertClass(params, LedgerParameters);
        const ret = wasm.transaction_addCalls(this.__wbg_ptr, segment, calls, params.__wbg_ptr, ttl, isLikeNone(zswap_inputs) ? 0 : addToExternrefTable0(zswap_inputs), isLikeNone(zswap_outputs) ? 0 : addToExternrefTable0(zswap_outputs), isLikeNone(zswap_transient) ? 0 : addToExternrefTable0(zswap_transient), expected_tx_shape);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _Transaction.__wrap(ret[0]);
      }
      /**
       * @param {any} segment
       * @param {any} raw_intent
       * @returns {Transaction}
       */
      addIntent(segment, raw_intent) {
        const ret = wasm.transaction_addIntent(this.__wbg_ptr, segment, raw_intent);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _Transaction.__wrap(ret[0]);
      }
      /**
       * @param {any} segment
       * @param {any} raw_offer
       * @returns {Transaction}
       */
      addZswapOffer(segment, raw_offer) {
        const ret = wasm.transaction_addZswapOffer(this.__wbg_ptr, segment, raw_offer);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _Transaction.__wrap(ret[0]);
      }
      /**
       * @returns {Transaction}
       */
      bind() {
        const ret = wasm.transaction_bind(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _Transaction.__wrap(ret[0]);
      }
      /**
       * @returns {bigint}
       */
      get bindingRandomness() {
        const ret = wasm.transaction_bindingRandomness(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {LedgerParameters} params
       * @param {boolean | null} [enforce_time_to_dismiss]
       * @returns {any}
       */
      cost(params, enforce_time_to_dismiss) {
        _assertClass(params, LedgerParameters);
        const ret = wasm.transaction_cost(this.__wbg_ptr, params.__wbg_ptr, isLikeNone(enforce_time_to_dismiss) ? 16777215 : enforce_time_to_dismiss ? 1 : 0);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {string} signature_marker
       * @param {string} proof_marker
       * @param {string} binding_marker
       * @param {Uint8Array} raw
       * @returns {Transaction}
       */
      static deserialize(signature_marker, proof_marker, binding_marker, raw) {
        const ptr0 = passStringToWasm0(signature_marker, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(proof_marker, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passStringToWasm0(binding_marker, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.transaction_deserialize(ptr0, len0, ptr1, len1, ptr2, len2, raw);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _Transaction.__wrap(ret[0]);
      }
      /**
       * @returns {Transaction}
       */
      eraseProofs() {
        const ret = wasm.transaction_eraseProofs(this.__wbg_ptr);
        return _Transaction.__wrap(ret);
      }
      /**
       * @returns {Transaction}
       */
      eraseSignatures() {
        const ret = wasm.transaction_eraseSignatures(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _Transaction.__wrap(ret[0]);
      }
      /**
       * @returns {Map<any, any> | undefined}
       */
      get fallibleOffer() {
        const ret = wasm.transaction_fallibleOffer(this.__wbg_ptr);
        return ret;
      }
      /**
       * @param {LedgerParameters} params
       * @param {boolean | null} [enforce_time_to_dismiss]
       * @returns {bigint}
       */
      fees(params, enforce_time_to_dismiss) {
        _assertClass(params, LedgerParameters);
        const ret = wasm.transaction_fees(this.__wbg_ptr, params.__wbg_ptr, isLikeNone(enforce_time_to_dismiss) ? 16777215 : enforce_time_to_dismiss ? 1 : 0);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {LedgerParameters} params
       * @param {number} n
       * @returns {bigint}
       */
      feesWithMargin(params, n) {
        _assertClass(params, LedgerParameters);
        const ret = wasm.transaction_feesWithMargin(this.__wbg_ptr, params.__wbg_ptr, n);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {string} network_id
       * @param {any} guaranteed
       * @param {any} fallible
       * @param {any} intent
       * @returns {Transaction}
       */
      static fromParts(network_id, guaranteed, fallible, intent) {
        const ptr0 = passStringToWasm0(network_id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.transaction_fromParts(ptr0, len0, guaranteed, fallible, intent);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _Transaction.__wrap(ret[0]);
      }
      /**
       * @param {string} network_id
       * @param {any} guaranteed
       * @param {any} fallible
       * @param {any} intent
       * @returns {Transaction}
       */
      static fromPartsRandomized(network_id, guaranteed, fallible, intent) {
        const ptr0 = passStringToWasm0(network_id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.transaction_fromPartsRandomized(ptr0, len0, guaranteed, fallible, intent);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _Transaction.__wrap(ret[0]);
      }
      /**
       * @param {ClaimRewardsTransaction} rewards
       * @returns {Transaction}
       */
      static fromRewards(rewards) {
        _assertClass(rewards, ClaimRewardsTransaction);
        const ret = wasm.transaction_fromRewards(rewards.__wbg_ptr);
        return _Transaction.__wrap(ret);
      }
      /**
       * @returns {ZswapOffer | undefined}
       */
      get guaranteedOffer() {
        const ret = wasm.transaction_guaranteedOffer(this.__wbg_ptr);
        return ret === 0 ? void 0 : ZswapOffer.__wrap(ret);
      }
      /**
       * @returns {string[]}
       */
      identifiers() {
        const ret = wasm.transaction_identifiers(this.__wbg_ptr);
        if (ret[3]) {
          throw takeFromExternrefTable0(ret[2]);
        }
        var v1 = getArrayJsValueFromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
      }
      /**
       * @param {number} segment
       * @param {bigint | null} [fees]
       * @returns {Map<any, any>}
       */
      imbalances(segment, fees) {
        const ret = wasm.transaction_imbalances(this.__wbg_ptr, segment, isLikeNone(fees) ? 0 : addToExternrefTable0(fees));
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @returns {Map<any, any> | undefined}
       */
      get intents() {
        const ret = wasm.transaction_intents(this.__wbg_ptr);
        return ret;
      }
      /**
       * @param {Transaction} other
       * @returns {Transaction}
       */
      merge(other) {
        _assertClass(other, _Transaction);
        const ret = wasm.transaction_merge(this.__wbg_ptr, other.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _Transaction.__wrap(ret[0]);
      }
      /**
       * @returns {Transaction}
       */
      mockProve() {
        const ret = wasm.transaction_mockProve(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _Transaction.__wrap(ret[0]);
      }
      constructor() {
        const ret = wasm.transaction_new();
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        TransactionFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @param {any} provider
       * @param {CostModel} cost_model
       * @returns {Promise<Transaction>}
       */
      prove(provider, cost_model) {
        _assertClass(cost_model, CostModel);
        const ret = wasm.transaction_prove(this.__wbg_ptr, provider, cost_model.__wbg_ptr);
        return ret;
      }
      /**
       * @returns {ClaimRewardsTransaction | undefined}
       */
      get rewards() {
        const ret = wasm.transaction_rewards(this.__wbg_ptr);
        return ret === 0 ? void 0 : ClaimRewardsTransaction.__wrap(ret);
      }
      /**
       * @returns {Uint8Array}
       */
      serialize() {
        const ret = wasm.transaction_serialize(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {Map<any, any> | null} [offers_map]
       */
      set fallibleOffer(offers_map) {
        const ret = wasm.transaction_set_fallibleOffer(this.__wbg_ptr, isLikeNone(offers_map) ? 0 : addToExternrefTable0(offers_map));
        if (ret[1]) {
          throw takeFromExternrefTable0(ret[0]);
        }
      }
      /**
       * @param {any} offer
       */
      set guaranteedOffer(offer) {
        const ret = wasm.transaction_set_guaranteedOffer(this.__wbg_ptr, offer);
        if (ret[1]) {
          throw takeFromExternrefTable0(ret[0]);
        }
      }
      /**
       * @param {Map<any, any> | null} [intents_map]
       */
      set intents(intents_map) {
        const ret = wasm.transaction_set_intents(this.__wbg_ptr, isLikeNone(intents_map) ? 0 : addToExternrefTable0(intents_map));
        if (ret[1]) {
          throw takeFromExternrefTable0(ret[0]);
        }
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.transaction_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
      /**
       * @returns {string}
       */
      transactionHash() {
        let deferred2_0;
        let deferred2_1;
        try {
          const ret = wasm.transaction_transactionHash(this.__wbg_ptr);
          var ptr1 = ret[0];
          var len1 = ret[1];
          if (ret[3]) {
            ptr1 = 0;
            len1 = 0;
            throw takeFromExternrefTable0(ret[2]);
          }
          deferred2_0 = ptr1;
          deferred2_1 = len1;
          return getStringFromWasm0(ptr1, len1);
        } finally {
          wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
        }
      }
      /**
       * @param {LedgerState} ref_state
       * @param {WellFormedStrictness} strictness
       * @param {Date} tblock
       * @returns {VerifiedTransaction}
       */
      wellFormed(ref_state, strictness, tblock) {
        _assertClass(ref_state, LedgerState);
        _assertClass(strictness, WellFormedStrictness);
        const ret = wasm.transaction_wellFormed(this.__wbg_ptr, ref_state.__wbg_ptr, strictness.__wbg_ptr, tblock);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return VerifiedTransaction.__wrap(ret[0]);
      }
    };
    if (Symbol.dispose) Transaction.prototype[Symbol.dispose] = Transaction.prototype.free;
    TransactionContext = class {
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        TransactionContextFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_transactioncontext_free(ptr, 0);
      }
      /**
       * @param {LedgerState} ref_state
       * @param {any} block_context
       * @param {any} whitelist
       */
      constructor(ref_state, block_context, whitelist) {
        _assertClass(ref_state, LedgerState);
        const ret = wasm.transactioncontext_new(ref_state.__wbg_ptr, block_context, whitelist);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        TransactionContextFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.transactioncontext_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) TransactionContext.prototype[Symbol.dispose] = TransactionContext.prototype.free;
    TransactionCostModel = class _TransactionCostModel {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_TransactionCostModel.prototype);
        obj.__wbg_ptr = ptr;
        TransactionCostModelFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        TransactionCostModelFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_transactioncostmodel_free(ptr, 0);
      }
      /**
       * @returns {any}
       */
      get baselineCost() {
        const ret = wasm.transactioncostmodel_baselineCost(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {Uint8Array} raw
       * @returns {TransactionCostModel}
       */
      static deserialize(raw) {
        const ret = wasm.transactioncostmodel_deserialize(raw);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _TransactionCostModel.__wrap(ret[0]);
      }
      /**
       * @returns {TransactionCostModel}
       */
      static initialTransactionCostModel() {
        const ret = wasm.transactioncostmodel_initialTransactionCostModel();
        return _TransactionCostModel.__wrap(ret);
      }
      constructor() {
        const ret = wasm.transactioncostmodel_new();
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        TransactionCostModelFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {CostModel}
       */
      get runtimeCostModel() {
        const ret = wasm.transactioncostmodel_runtimeCostModel(this.__wbg_ptr);
        return CostModel.__wrap(ret);
      }
      /**
       * @returns {Uint8Array}
       */
      serialize() {
        const ret = wasm.transactioncostmodel_serialize(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.transactioncostmodel_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) TransactionCostModel.prototype[Symbol.dispose] = TransactionCostModel.prototype.free;
    TransactionResult = class _TransactionResult {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_TransactionResult.prototype);
        obj.__wbg_ptr = ptr;
        TransactionResultFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        TransactionResultFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_transactionresult_free(ptr, 0);
      }
      /**
       * @returns {string | undefined}
       */
      get error() {
        const ret = wasm.transactionresult_error(this.__wbg_ptr);
        let v1;
        if (ret[0] !== 0) {
          v1 = getStringFromWasm0(ret[0], ret[1]).slice();
          wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        }
        return v1;
      }
      /**
       * @returns {Event[]}
       */
      get events() {
        const ret = wasm.transactionresult_events(this.__wbg_ptr);
        var v1 = getArrayJsValueFromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
      }
      constructor() {
        const ret = wasm.transactionresult_new();
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        TransactionResultFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {Map<any, any> | undefined}
       */
      get successfulSegments() {
        const ret = wasm.transactionresult_successfulSegments(this.__wbg_ptr);
        return ret;
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.transactionresult_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
      /**
       * @returns {string}
       */
      get type() {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.transactionresult_type_(this.__wbg_ptr);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) TransactionResult.prototype[Symbol.dispose] = TransactionResult.prototype.free;
    TransactionShape = class _TransactionShape {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_TransactionShape.prototype);
        obj.__wbg_ptr = ptr;
        TransactionShapeFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        TransactionShapeFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_transactionshape_free(ptr, 0);
      }
      /**
       * @returns {number}
       */
      get dustDeregistrations() {
        const ret = wasm.transactionshape_dustDeregistrations(this.__wbg_ptr);
        return ret >>> 0;
      }
      /**
       * @returns {number}
       */
      get dustRegistrations() {
        const ret = wasm.transactionshape_dustRegistrations(this.__wbg_ptr);
        return ret >>> 0;
      }
      /**
       * @returns {number}
       */
      get dustSpends() {
        const ret = wasm.transactionshape_dustSpends(this.__wbg_ptr);
        return ret >>> 0;
      }
      /**
       * @param {any[]} calls
       * @param {LedgerParameters} params
       * @returns {TransactionShape}
       */
      static forCalls(calls, params) {
        const ptr0 = passArrayJsValueToWasm0(calls, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        _assertClass(params, LedgerParameters);
        const ret = wasm.transactionshape_forCalls(ptr0, len0, params.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _TransactionShape.__wrap(ret[0]);
      }
      /**
       * @returns {number}
       */
      get intents() {
        const ret = wasm.transactionshape_intents(this.__wbg_ptr);
        return ret >>> 0;
      }
      /**
       * @returns {number}
       */
      get nightOutputs() {
        const ret = wasm.transactionshape_nightOutputs(this.__wbg_ptr);
        return ret >>> 0;
      }
      /**
       * @returns {number}
       */
      get nightSpends() {
        const ret = wasm.transactionshape_nightSpends(this.__wbg_ptr);
        return ret >>> 0;
      }
      /**
       * @returns {number}
       */
      get nonNightUnshieldedOutputs() {
        const ret = wasm.transactionshape_nonNightUnshieldedOutputs(this.__wbg_ptr);
        return ret >>> 0;
      }
      /**
       * @returns {number}
       */
      get nonNightUnshieldedSpends() {
        const ret = wasm.transactionshape_nonNightUnshieldedSpends(this.__wbg_ptr);
        return ret >>> 0;
      }
      /**
       * @param {number} dust_deregistrations
       */
      set dustDeregistrations(dust_deregistrations) {
        wasm.transactionshape_set_dustDeregistrations(this.__wbg_ptr, dust_deregistrations);
      }
      /**
       * @param {number} dust_registrations
       */
      set dustRegistrations(dust_registrations) {
        wasm.transactionshape_set_dustRegistrations(this.__wbg_ptr, dust_registrations);
      }
      /**
       * @param {number} dust_spends
       */
      set dustSpends(dust_spends) {
        wasm.transactionshape_set_dustSpends(this.__wbg_ptr, dust_spends);
      }
      /**
       * @param {number} intents
       */
      set intents(intents) {
        wasm.transactionshape_set_intents(this.__wbg_ptr, intents);
      }
      /**
       * @param {number} night_outputs
       */
      set nightOutputs(night_outputs) {
        wasm.transactionshape_set_nightOutputs(this.__wbg_ptr, night_outputs);
      }
      /**
       * @param {number} night_spends
       */
      set nightSpends(night_spends) {
        wasm.transactionshape_set_nightSpends(this.__wbg_ptr, night_spends);
      }
      /**
       * @param {number} non_night_unshielded_outputs
       */
      set nonNightUnshieldedOutputs(non_night_unshielded_outputs) {
        wasm.transactionshape_set_nonNightUnshieldedOutputs(this.__wbg_ptr, non_night_unshielded_outputs);
      }
      /**
       * @param {number} non_night_unshielded_spends
       */
      set nonNightUnshieldedSpends(non_night_unshielded_spends) {
        wasm.transactionshape_set_nonNightUnshieldedSpends(this.__wbg_ptr, non_night_unshielded_spends);
      }
      /**
       * @param {number} zswap_inputs
       */
      set zswapInputs(zswap_inputs) {
        wasm.transactionshape_set_zswapInputs(this.__wbg_ptr, zswap_inputs);
      }
      /**
       * @param {number} zswap_outputs
       */
      set zswapOutputs(zswap_outputs) {
        wasm.transactionshape_set_zswapOutputs(this.__wbg_ptr, zswap_outputs);
      }
      /**
       * @param {number} zswap_transients
       */
      set zswapTransients(zswap_transients) {
        wasm.transactionshape_set_zswapTransients(this.__wbg_ptr, zswap_transients);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.transactionshape_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
      /**
       * @returns {number}
       */
      get zswapInputs() {
        const ret = wasm.transactionshape_zswapInputs(this.__wbg_ptr);
        return ret >>> 0;
      }
      /**
       * @returns {number}
       */
      get zswapOutputs() {
        const ret = wasm.transactionshape_zswapOutputs(this.__wbg_ptr);
        return ret >>> 0;
      }
      /**
       * @returns {number}
       */
      get zswapTransients() {
        const ret = wasm.transactionshape_zswapTransients(this.__wbg_ptr);
        return ret >>> 0;
      }
    };
    if (Symbol.dispose) TransactionShape.prototype[Symbol.dispose] = TransactionShape.prototype.free;
    UnshieldedOffer = class _UnshieldedOffer {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_UnshieldedOffer.prototype);
        obj.__wbg_ptr = ptr;
        UnshieldedOfferFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        UnshieldedOfferFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_unshieldedoffer_free(ptr, 0);
      }
      /**
       * @param {any[]} signatures
       * @returns {UnshieldedOffer}
       */
      addSignatures(signatures) {
        const ptr0 = passArrayJsValueToWasm0(signatures, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.unshieldedoffer_addSignatures(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _UnshieldedOffer.__wrap(ret[0]);
      }
      constructor() {
        const ret = wasm.unshieldedoffer_construct();
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        UnshieldedOfferFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {UnshieldedOffer}
       */
      eraseSignatures() {
        const ret = wasm.unshieldedoffer_eraseSignatures(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _UnshieldedOffer.__wrap(ret[0]);
      }
      /**
       * @returns {any[]}
       */
      get inputs() {
        const ret = wasm.unshieldedoffer_inputs(this.__wbg_ptr);
        if (ret[3]) {
          throw takeFromExternrefTable0(ret[2]);
        }
        var v1 = getArrayJsValueFromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
      }
      /**
       * @param {any[]} inputs
       * @param {any[]} outputs
       * @param {any[]} signatures
       * @returns {UnshieldedOffer}
       */
      static new(inputs, outputs, signatures) {
        const ptr0 = passArrayJsValueToWasm0(inputs, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayJsValueToWasm0(outputs, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayJsValueToWasm0(signatures, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.unshieldedoffer_new(ptr0, len0, ptr1, len1, ptr2, len2);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _UnshieldedOffer.__wrap(ret[0]);
      }
      /**
       * @returns {any[]}
       */
      get outputs() {
        const ret = wasm.unshieldedoffer_outputs(this.__wbg_ptr);
        if (ret[3]) {
          throw takeFromExternrefTable0(ret[2]);
        }
        var v1 = getArrayJsValueFromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
      }
      /**
       * @returns {any[]}
       */
      get signatures() {
        const ret = wasm.unshieldedoffer_signatures(this.__wbg_ptr);
        var v1 = getArrayJsValueFromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.unshieldedoffer_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) UnshieldedOffer.prototype[Symbol.dispose] = UnshieldedOffer.prototype.free;
    UtxoMeta = class _UtxoMeta {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_UtxoMeta.prototype);
        obj.__wbg_ptr = ptr;
        UtxoMetaFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        UtxoMetaFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_utxometa_free(ptr, 0);
      }
      /**
       * @returns {Date}
       */
      get ctime() {
        const ret = wasm.utxometa_ctime(this.__wbg_ptr);
        return ret;
      }
      /**
       * @param {Date} ctime
       */
      constructor(ctime) {
        const ret = wasm.utxometa_new(ctime);
        this.__wbg_ptr = ret >>> 0;
        UtxoMetaFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @param {Date} ctime
       */
      set ctime(ctime) {
        const ret = wasm.utxometa_set_ctime(this.__wbg_ptr, ctime);
        if (ret[1]) {
          throw takeFromExternrefTable0(ret[0]);
        }
      }
    };
    if (Symbol.dispose) UtxoMeta.prototype[Symbol.dispose] = UtxoMeta.prototype.free;
    UtxoState = class _UtxoState {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_UtxoState.prototype);
        obj.__wbg_ptr = ptr;
        UtxoStateFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        UtxoStateFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_utxostate_free(ptr, 0);
      }
      /**
       * @param {UtxoState} prior
       * @param {Function | null} [filter_by]
       * @returns {Array<any>}
       */
      delta(prior, filter_by) {
        _assertClass(prior, _UtxoState);
        const ret = wasm.utxostate_delta(this.__wbg_ptr, prior.__wbg_ptr, isLikeNone(filter_by) ? 0 : addToExternrefTable0(filter_by));
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {string} user_address
       * @returns {Set<any>}
       */
      filter(user_address) {
        const ptr0 = passStringToWasm0(user_address, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.utxostate_filter(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {any} utxo
       * @returns {UtxoMeta | undefined}
       */
      lookupMeta(utxo) {
        const ret = wasm.utxostate_lookupMeta(this.__wbg_ptr, utxo);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return ret[0] === 0 ? void 0 : UtxoMeta.__wrap(ret[0]);
      }
      /**
       * @param {Map<any, any>} utxo_map
       * @returns {UtxoState}
       */
      static new(utxo_map) {
        const ret = wasm.utxostate_new(utxo_map);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _UtxoState.__wrap(ret[0]);
      }
      /**
       * @returns {Set<any>}
       */
      get utxos() {
        const ret = wasm.utxostate_utxos(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
    };
    if (Symbol.dispose) UtxoState.prototype[Symbol.dispose] = UtxoState.prototype.free;
    VerifiedTransaction = class _VerifiedTransaction {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_VerifiedTransaction.prototype);
        obj.__wbg_ptr = ptr;
        VerifiedTransactionFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        VerifiedTransactionFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_verifiedtransaction_free(ptr, 0);
      }
      /**
       * @returns {Transaction}
       */
      get transaction() {
        const ret = wasm.verifiedtransaction_transaction(this.__wbg_ptr);
        return Transaction.__wrap(ret);
      }
    };
    if (Symbol.dispose) VerifiedTransaction.prototype[Symbol.dispose] = VerifiedTransaction.prototype.free;
    VerifierKeyInsert = class _VerifierKeyInsert {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_VerifierKeyInsert.prototype);
        obj.__wbg_ptr = ptr;
        VerifierKeyInsertFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        VerifierKeyInsertFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_verifierkeyinsert_free(ptr, 0);
      }
      /**
       * @param {any} operation
       * @param {ContractOperationVersionedVerifierKey} vk
       */
      constructor(operation, vk) {
        _assertClass(vk, ContractOperationVersionedVerifierKey);
        const ret = wasm.verifierkeyinsert_new(operation, vk.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        VerifierKeyInsertFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {any}
       */
      get operation() {
        const ret = wasm.verifierkeyinsert_operation(this.__wbg_ptr);
        return ret;
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.verifierkeyinsert_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
      /**
       * @returns {ContractOperationVersionedVerifierKey}
       */
      get vk() {
        const ret = wasm.verifierkeyinsert_vk(this.__wbg_ptr);
        return ContractOperationVersionedVerifierKey.__wrap(ret);
      }
    };
    if (Symbol.dispose) VerifierKeyInsert.prototype[Symbol.dispose] = VerifierKeyInsert.prototype.free;
    VerifierKeyRemove = class _VerifierKeyRemove {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_VerifierKeyRemove.prototype);
        obj.__wbg_ptr = ptr;
        VerifierKeyRemoveFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        VerifierKeyRemoveFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_verifierkeyremove_free(ptr, 0);
      }
      /**
       * @param {any} operation
       * @param {ContractOperationVersion} version
       */
      constructor(operation, version) {
        _assertClass(version, ContractOperationVersion);
        const ret = wasm.verifierkeyremove_new(operation, version.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        VerifierKeyRemoveFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {any}
       */
      get operation() {
        const ret = wasm.verifierkeyremove_operation(this.__wbg_ptr);
        return ret;
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.verifierkeyremove_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
      /**
       * @returns {ContractOperationVersion}
       */
      get version() {
        const ret = wasm.verifierkeyremove_version(this.__wbg_ptr);
        return ContractOperationVersion.__wrap(ret);
      }
    };
    if (Symbol.dispose) VerifierKeyRemove.prototype[Symbol.dispose] = VerifierKeyRemove.prototype.free;
    VmResults = class _VmResults {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_VmResults.prototype);
        obj.__wbg_ptr = ptr;
        VmResultsFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        VmResultsFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_vmresults_free(ptr, 0);
      }
      /**
       * @returns {any}
       */
      get events() {
        const ret = wasm.vmresults_events(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @returns {any}
       */
      get gasCost() {
        const ret = wasm.vmresults_gas_cost(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      constructor() {
        const ret = wasm.vmresults_new();
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return StateValue.__wrap(ret[0]);
      }
      /**
       * @returns {VmStack}
       */
      get stack() {
        const ret = wasm.vmresults_stack(this.__wbg_ptr);
        return VmStack.__wrap(ret);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.vmresults_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) VmResults.prototype[Symbol.dispose] = VmResults.prototype.free;
    VmStack = class _VmStack {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_VmStack.prototype);
        obj.__wbg_ptr = ptr;
        VmStackFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        VmStackFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_vmstack_free(ptr, 0);
      }
      /**
       * @param {number} idx
       * @returns {StateValue | undefined}
       */
      get(idx) {
        const ret = wasm.vmstack_get(this.__wbg_ptr, idx);
        return ret === 0 ? void 0 : StateValue.__wrap(ret);
      }
      /**
       * @param {number} idx
       * @returns {boolean | undefined}
       */
      isStrong(idx) {
        const ret = wasm.vmstack_isStrong(this.__wbg_ptr, idx);
        return ret === 16777215 ? void 0 : ret !== 0;
      }
      /**
       * @returns {number}
       */
      length() {
        const ret = wasm.vmstack_length(this.__wbg_ptr);
        return ret >>> 0;
      }
      constructor() {
        const ret = wasm.vmstack_new();
        this.__wbg_ptr = ret >>> 0;
        VmStackFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @param {StateValue} value
       * @param {boolean} is_strong
       */
      push(value, is_strong) {
        _assertClass(value, StateValue);
        wasm.vmstack_push(this.__wbg_ptr, value.__wbg_ptr, is_strong);
      }
      removeLast() {
        wasm.vmstack_removeLast(this.__wbg_ptr);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.vmstack_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) VmStack.prototype[Symbol.dispose] = VmStack.prototype.free;
    WellFormedStrictness = class {
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        WellFormedStrictnessFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_wellformedstrictness_free(ptr, 0);
      }
      /**
       * @returns {boolean}
       */
      get enforceBalancing() {
        const ret = wasm.wellformedstrictness_enforce_balancing(this.__wbg_ptr);
        return ret !== 0;
      }
      /**
       * @returns {boolean}
       */
      get enforceLimits() {
        const ret = wasm.wellformedstrictness_enforce_limits(this.__wbg_ptr);
        return ret !== 0;
      }
      constructor() {
        const ret = wasm.wellformedstrictness_new();
        this.__wbg_ptr = ret >>> 0;
        WellFormedStrictnessFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @param {boolean} value
       */
      set enforceBalancing(value) {
        wasm.wellformedstrictness_set_enforce_balancing(this.__wbg_ptr, value);
      }
      /**
       * @param {boolean} value
       */
      set enforceLimits(value) {
        wasm.wellformedstrictness_set_enforce_limits(this.__wbg_ptr, value);
      }
      /**
       * @param {boolean} value
       */
      set verifyContractProofs(value) {
        wasm.wellformedstrictness_set_verify_contract_proofs(this.__wbg_ptr, value);
      }
      /**
       * @param {boolean} value
       */
      set verifyNativeProofs(value) {
        wasm.wellformedstrictness_set_verify_native_proofs(this.__wbg_ptr, value);
      }
      /**
       * @param {boolean} value
       */
      set verifySignatures(value) {
        wasm.wellformedstrictness_set_verify_signatures(this.__wbg_ptr, value);
      }
      /**
       * @returns {boolean}
       */
      get verifyContractProofs() {
        const ret = wasm.wellformedstrictness_verify_contract_proofs(this.__wbg_ptr);
        return ret !== 0;
      }
      /**
       * @returns {boolean}
       */
      get verifyNativeProofs() {
        const ret = wasm.wellformedstrictness_verify_native_proofs(this.__wbg_ptr);
        return ret !== 0;
      }
      /**
       * @returns {boolean}
       */
      get verifySignatures() {
        const ret = wasm.wellformedstrictness_verify_signatures(this.__wbg_ptr);
        return ret !== 0;
      }
    };
    if (Symbol.dispose) WellFormedStrictness.prototype[Symbol.dispose] = WellFormedStrictness.prototype.free;
    ZswapChainState = class _ZswapChainState {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_ZswapChainState.prototype);
        obj.__wbg_ptr = ptr;
        ZswapChainStateFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ZswapChainStateFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_zswapchainstate_free(ptr, 0);
      }
      /**
       * @param {Uint8Array} raw
       * @returns {ZswapChainState}
       */
      static deserialize(raw) {
        const ret = wasm.zswapchainstate_deserialize(raw);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _ZswapChainState.__wrap(ret[0]);
      }
      /**
       * @param {Uint8Array} raw
       * @returns {ZswapChainState}
       */
      static deserializeFromLedgerState(raw) {
        const ret = wasm.zswapchainstate_deserializeFromLedgerState(raw);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _ZswapChainState.__wrap(ret[0]);
      }
      /**
       * @param {string} contract_address
       * @returns {ZswapChainState}
       */
      filter(contract_address) {
        const ptr0 = passStringToWasm0(contract_address, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.zswapchainstate_filter(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _ZswapChainState.__wrap(ret[0]);
      }
      /**
       * @returns {bigint}
       */
      get firstFree() {
        const ret = wasm.zswapchainstate_firstFree(this.__wbg_ptr);
        return BigInt.asUintN(64, ret);
      }
      constructor() {
        const ret = wasm.zswapchainstate_new();
        this.__wbg_ptr = ret >>> 0;
        ZswapChainStateFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @param {Date} tblock
       * @param {bigint} retention_duration
       * @returns {ZswapChainState}
       */
      postBlockUpdate(tblock, retention_duration) {
        const ret = wasm.zswapchainstate_postBlockUpdate(this.__wbg_ptr, tblock, retention_duration);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _ZswapChainState.__wrap(ret[0]);
      }
      /**
       * @returns {Uint8Array}
       */
      serialize() {
        const ret = wasm.zswapchainstate_serialize(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.zswapchainstate_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
      /**
       * @param {ZswapOffer} offer
       * @param {any} whitelist
       * @returns {any}
       */
      tryApply(offer, whitelist) {
        _assertClass(offer, ZswapOffer);
        const ret = wasm.zswapchainstate_tryApply(this.__wbg_ptr, offer.__wbg_ptr, whitelist);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
    };
    if (Symbol.dispose) ZswapChainState.prototype[Symbol.dispose] = ZswapChainState.prototype.free;
    ZswapInput = class _ZswapInput {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_ZswapInput.prototype);
        obj.__wbg_ptr = ptr;
        ZswapInputFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ZswapInputFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_zswapinput_free(ptr, 0);
      }
      /**
       * @returns {string | undefined}
       */
      get contractAddress() {
        const ret = wasm.zswapinput_contractAddress(this.__wbg_ptr);
        if (ret[3]) {
          throw takeFromExternrefTable0(ret[2]);
        }
        let v1;
        if (ret[0] !== 0) {
          v1 = getStringFromWasm0(ret[0], ret[1]).slice();
          wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        }
        return v1;
      }
      /**
       * @param {string} proof_marker
       * @param {Uint8Array} raw
       * @returns {ZswapInput}
       */
      static deserialize(proof_marker, raw) {
        const ptr0 = passStringToWasm0(proof_marker, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.zswapinput_deserialize(ptr0, len0, raw);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _ZswapInput.__wrap(ret[0]);
      }
      constructor() {
        const ret = wasm.zswapinput_new();
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        ZswapInputFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @param {any} coin
       * @param {number | null | undefined} segment
       * @param {string} contract
       * @param {ZswapChainState} state
       * @returns {ZswapInput}
       */
      static newContractOwned(coin, segment, contract, state) {
        const ptr0 = passStringToWasm0(contract, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        _assertClass(state, ZswapChainState);
        const ret = wasm.zswapinput_newContractOwned(coin, isLikeNone(segment) ? 16777215 : segment, ptr0, len0, state.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _ZswapInput.__wrap(ret[0]);
      }
      /**
       * @returns {string}
       */
      get nullifier() {
        let deferred2_0;
        let deferred2_1;
        try {
          const ret = wasm.zswapinput_nullifier(this.__wbg_ptr);
          var ptr1 = ret[0];
          var len1 = ret[1];
          if (ret[3]) {
            ptr1 = 0;
            len1 = 0;
            throw takeFromExternrefTable0(ret[2]);
          }
          deferred2_0 = ptr1;
          deferred2_1 = len1;
          return getStringFromWasm0(ptr1, len1);
        } finally {
          wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
        }
      }
      /**
       * @returns {any}
       */
      get proof() {
        const ret = wasm.zswapinput_proof(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @returns {Uint8Array}
       */
      serialize() {
        const ret = wasm.zswapinput_serialize(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.zswapinput_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) ZswapInput.prototype[Symbol.dispose] = ZswapInput.prototype.free;
    ZswapLocalState = class _ZswapLocalState {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_ZswapLocalState.prototype);
        obj.__wbg_ptr = ptr;
        ZswapLocalStateFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ZswapLocalStateFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_zswaplocalstate_free(ptr, 0);
      }
      /**
       * @param {ZswapSecretKeys} secret_keys
       * @param {ZswapOffer} offer
       * @returns {ZswapLocalState}
       */
      apply(secret_keys, offer) {
        _assertClass(secret_keys, ZswapSecretKeys);
        _assertClass(offer, ZswapOffer);
        const ret = wasm.zswaplocalstate_apply(this.__wbg_ptr, secret_keys.__wbg_ptr, offer.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _ZswapLocalState.__wrap(ret[0]);
      }
      /**
       * @param {MerkleTreeCollapsedUpdate} update
       * @returns {ZswapLocalState}
       */
      applyCollapsedUpdate(update) {
        _assertClass(update, MerkleTreeCollapsedUpdate);
        const ret = wasm.zswaplocalstate_applyCollapsedUpdate(this.__wbg_ptr, update.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _ZswapLocalState.__wrap(ret[0]);
      }
      /**
       * @param {ZswapOffer} offer
       * @returns {ZswapLocalState}
       */
      applyFailed(offer) {
        _assertClass(offer, ZswapOffer);
        const ret = wasm.zswaplocalstate_applyFailed(this.__wbg_ptr, offer.__wbg_ptr);
        return _ZswapLocalState.__wrap(ret);
      }
      /**
       * @param {ZswapSecretKeys} secret_keys
       * @param {ZswapOffer} offer
       * @returns {ZswapLocalStateWithChanges}
       */
      applyWithChanges(secret_keys, offer) {
        _assertClass(secret_keys, ZswapSecretKeys);
        _assertClass(offer, ZswapOffer);
        const ret = wasm.zswaplocalstate_applyWithChanges(this.__wbg_ptr, secret_keys.__wbg_ptr, offer.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return ZswapLocalStateWithChanges.__wrap(ret[0]);
      }
      /**
       * @param {Date} _time
       * @returns {ZswapLocalState}
       */
      clearPending(_time) {
        const ret = wasm.zswaplocalstate_clearPending(this.__wbg_ptr, _time);
        return _ZswapLocalState.__wrap(ret);
      }
      /**
       * @returns {Set<any>}
       */
      get coins() {
        const ret = wasm.zswaplocalstate_coins(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {Uint8Array} raw
       * @returns {ZswapLocalState}
       */
      static deserialize(raw) {
        const ret = wasm.zswaplocalstate_deserialize(raw);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _ZswapLocalState.__wrap(ret[0]);
      }
      /**
       * @returns {bigint}
       */
      get firstFree() {
        const ret = wasm.zswaplocalstate_firstFree(this.__wbg_ptr);
        return BigInt.asUintN(64, ret);
      }
      /**
       * @param {ZswapSecretKeys} secret_keys
       * @param {any} coin
       * @returns {ZswapLocalState}
       */
      insertCoin(secret_keys, coin) {
        _assertClass(secret_keys, ZswapSecretKeys);
        const ret = wasm.zswaplocalstate_insertCoin(this.__wbg_ptr, secret_keys.__wbg_ptr, coin);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _ZswapLocalState.__wrap(ret[0]);
      }
      /**
       * @returns {any}
       */
      get merkleTreeRoot() {
        const ret = wasm.zswaplocalstate_merkle_tree_root(this.__wbg_ptr);
        return ret;
      }
      constructor() {
        const ret = wasm.zswaplocalstate_new();
        this.__wbg_ptr = ret >>> 0;
        ZswapLocalStateFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {Map<any, any>}
       */
      get pendingOutputs() {
        const ret = wasm.zswaplocalstate_pendingOutputs(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @returns {Map<any, any>}
       */
      get pendingSpends() {
        const ret = wasm.zswaplocalstate_pendingSpends(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {string} nullifier
       * @returns {ZswapLocalState}
       */
      removeCoinByNullifier(nullifier) {
        const ptr0 = passStringToWasm0(nullifier, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.zswaplocalstate_removeCoinByNullifier(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _ZswapLocalState.__wrap(ret[0]);
      }
      /**
       * @param {ZswapSecretKeys} secret_keys
       * @param {Event[]} events
       * @returns {ZswapLocalState}
       */
      replayEvents(secret_keys, events) {
        _assertClass(secret_keys, ZswapSecretKeys);
        const ptr0 = passArrayJsValueToWasm0(events, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.zswaplocalstate_replayEvents(this.__wbg_ptr, secret_keys.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _ZswapLocalState.__wrap(ret[0]);
      }
      /**
       * @param {ZswapSecretKeys} secret_keys
       * @param {Event[]} events
       * @returns {ZswapLocalStateWithChanges}
       */
      replayEventsWithChanges(secret_keys, events) {
        _assertClass(secret_keys, ZswapSecretKeys);
        const ptr0 = passArrayJsValueToWasm0(events, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.zswaplocalstate_replayEventsWithChanges(this.__wbg_ptr, secret_keys.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return ZswapLocalStateWithChanges.__wrap(ret[0]);
      }
      /**
       * @param {ZswapSecretKeys} secret_keys
       * @param {Uint8Array} raw_events
       * @returns {ZswapLocalStateWithChanges}
       */
      replayRawEvents(secret_keys, raw_events) {
        _assertClass(secret_keys, ZswapSecretKeys);
        const ptr0 = passArray8ToWasm0(raw_events, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.zswaplocalstate_replayRawEvents(this.__wbg_ptr, secret_keys.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return ZswapLocalStateWithChanges.__wrap(ret[0]);
      }
      /**
       * @param {Transaction} tx
       * @returns {ZswapLocalState}
       */
      revertTransaction(tx) {
        _assertClass(tx, Transaction);
        const ret = wasm.zswaplocalstate_revertTransaction(this.__wbg_ptr, tx.__wbg_ptr);
        return _ZswapLocalState.__wrap(ret);
      }
      /**
       * @returns {Uint8Array}
       */
      serialize() {
        const ret = wasm.zswaplocalstate_serialize(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {ZswapSecretKeys} secret_keys
       * @param {any} coin
       * @param {number | null} [segment]
       * @param {Date | null} [_ttl]
       * @returns {any}
       */
      spend(secret_keys, coin, segment, _ttl) {
        _assertClass(secret_keys, ZswapSecretKeys);
        const ret = wasm.zswaplocalstate_spend(this.__wbg_ptr, secret_keys.__wbg_ptr, coin, isLikeNone(segment) ? 16777215 : segment, isLikeNone(_ttl) ? 0 : addToExternrefTable0(_ttl));
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {ZswapSecretKeys} secret_keys
       * @param {any} coin
       * @param {number | null | undefined} segment
       * @param {ZswapOutput} output
       * @param {Date | null} [_ttl]
       * @returns {any}
       */
      spendFromOutput(secret_keys, coin, segment, output, _ttl) {
        _assertClass(secret_keys, ZswapSecretKeys);
        _assertClass(output, ZswapOutput);
        const ret = wasm.zswaplocalstate_spendFromOutput(this.__wbg_ptr, secret_keys.__wbg_ptr, coin, isLikeNone(segment) ? 16777215 : segment, output.__wbg_ptr, isLikeNone(_ttl) ? 0 : addToExternrefTable0(_ttl));
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.zswaplocalstate_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
      /**
       * @param {string} coin_public_key
       * @param {any} coin
       * @returns {ZswapLocalState}
       */
      watchFor(coin_public_key, coin) {
        const ptr0 = passStringToWasm0(coin_public_key, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.zswaplocalstate_watchFor(this.__wbg_ptr, ptr0, len0, coin);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _ZswapLocalState.__wrap(ret[0]);
      }
    };
    if (Symbol.dispose) ZswapLocalState.prototype[Symbol.dispose] = ZswapLocalState.prototype.free;
    ZswapLocalStateWithChanges = class _ZswapLocalStateWithChanges {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_ZswapLocalStateWithChanges.prototype);
        obj.__wbg_ptr = ptr;
        ZswapLocalStateWithChangesFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ZswapLocalStateWithChangesFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_zswaplocalstatewithchanges_free(ptr, 0);
      }
      /**
       * @returns {ZswapStateChanges[]}
       */
      get changes() {
        const ret = wasm.zswaplocalstatewithchanges_changes(this.__wbg_ptr);
        var v1 = getArrayJsValueFromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
      }
      /**
       * @returns {ZswapLocalState}
       */
      get state() {
        const ret = wasm.zswaplocalstatewithchanges_state(this.__wbg_ptr);
        return ZswapLocalState.__wrap(ret);
      }
    };
    if (Symbol.dispose) ZswapLocalStateWithChanges.prototype[Symbol.dispose] = ZswapLocalStateWithChanges.prototype.free;
    ZswapOffer = class _ZswapOffer {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_ZswapOffer.prototype);
        obj.__wbg_ptr = ptr;
        ZswapOfferFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ZswapOfferFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_zswapoffer_free(ptr, 0);
      }
      /**
       * @returns {Map<any, any>}
       */
      get deltas() {
        const ret = wasm.zswapoffer_deltas(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {string} proof_marker
       * @param {Uint8Array} raw
       * @returns {ZswapOffer}
       */
      static deserialize(proof_marker, raw) {
        const ptr0 = passStringToWasm0(proof_marker, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.zswapoffer_deserialize(ptr0, len0, raw);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _ZswapOffer.__wrap(ret[0]);
      }
      /**
       * @param {ZswapInput} input
       * @param {string | null} [_type]
       * @param {bigint | null} [_value]
       * @returns {ZswapOffer}
       */
      static fromInput(input, _type, _value) {
        _assertClass(input, ZswapInput);
        var ptr0 = isLikeNone(_type) ? 0 : passStringToWasm0(_type, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        var len0 = WASM_VECTOR_LEN;
        const ret = wasm.zswapoffer_fromInput(input.__wbg_ptr, ptr0, len0, isLikeNone(_value) ? 0 : addToExternrefTable0(_value));
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _ZswapOffer.__wrap(ret[0]);
      }
      /**
       * @param {ZswapOutput} output
       * @param {string | null} [_type]
       * @param {bigint | null} [_value]
       * @returns {ZswapOffer}
       */
      static fromOutput(output, _type, _value) {
        _assertClass(output, ZswapOutput);
        var ptr0 = isLikeNone(_type) ? 0 : passStringToWasm0(_type, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        var len0 = WASM_VECTOR_LEN;
        const ret = wasm.zswapoffer_fromOutput(output.__wbg_ptr, ptr0, len0, isLikeNone(_value) ? 0 : addToExternrefTable0(_value));
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _ZswapOffer.__wrap(ret[0]);
      }
      /**
       * @param {ZswapTransient} transient
       * @returns {ZswapOffer}
       */
      static fromTransient(transient) {
        _assertClass(transient, ZswapTransient);
        const ret = wasm.zswapoffer_fromTransient(transient.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _ZswapOffer.__wrap(ret[0]);
      }
      /**
       * @returns {any[]}
       */
      get inputs() {
        const ret = wasm.zswapoffer_inputs(this.__wbg_ptr);
        var v1 = getArrayJsValueFromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
      }
      /**
       * @param {ZswapOffer} other
       * @returns {ZswapOffer}
       */
      merge(other) {
        _assertClass(other, _ZswapOffer);
        const ret = wasm.zswapoffer_merge(this.__wbg_ptr, other.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _ZswapOffer.__wrap(ret[0]);
      }
      constructor() {
        const ret = wasm.zswapoffer_new();
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        ZswapOfferFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {any[]}
       */
      get outputs() {
        const ret = wasm.zswapoffer_outputs(this.__wbg_ptr);
        var v1 = getArrayJsValueFromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
      }
      /**
       * @returns {Uint8Array}
       */
      serialize() {
        const ret = wasm.zswapoffer_serialize(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.zswapoffer_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
      /**
       * @returns {any[]}
       */
      get transients() {
        const ret = wasm.zswapoffer_transients(this.__wbg_ptr);
        var v1 = getArrayJsValueFromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
      }
    };
    if (Symbol.dispose) ZswapOffer.prototype[Symbol.dispose] = ZswapOffer.prototype.free;
    ZswapOutput = class _ZswapOutput {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_ZswapOutput.prototype);
        obj.__wbg_ptr = ptr;
        ZswapOutputFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ZswapOutputFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_zswapoutput_free(ptr, 0);
      }
      /**
       * @returns {string}
       */
      get commitment() {
        let deferred2_0;
        let deferred2_1;
        try {
          const ret = wasm.zswapoutput_commitment(this.__wbg_ptr);
          var ptr1 = ret[0];
          var len1 = ret[1];
          if (ret[3]) {
            ptr1 = 0;
            len1 = 0;
            throw takeFromExternrefTable0(ret[2]);
          }
          deferred2_0 = ptr1;
          deferred2_1 = len1;
          return getStringFromWasm0(ptr1, len1);
        } finally {
          wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
        }
      }
      constructor() {
        const ret = wasm.zswapoutput_construct();
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        ZswapOutputFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {string | undefined}
       */
      get contractAddress() {
        const ret = wasm.zswapoutput_contractAddress(this.__wbg_ptr);
        if (ret[3]) {
          throw takeFromExternrefTable0(ret[2]);
        }
        let v1;
        if (ret[0] !== 0) {
          v1 = getStringFromWasm0(ret[0], ret[1]).slice();
          wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        }
        return v1;
      }
      /**
       * @param {string} proof_marker
       * @param {Uint8Array} raw
       * @returns {ZswapOutput}
       */
      static deserialize(proof_marker, raw) {
        const ptr0 = passStringToWasm0(proof_marker, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.zswapoutput_deserialize(ptr0, len0, raw);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _ZswapOutput.__wrap(ret[0]);
      }
      /**
       * @param {any} coin
       * @param {number | null | undefined} segment
       * @param {string} target_cpk
       * @param {string} target_epk
       * @returns {ZswapOutput}
       */
      static new(coin, segment, target_cpk, target_epk) {
        const ptr0 = passStringToWasm0(target_cpk, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(target_epk, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.zswapoutput_new(coin, isLikeNone(segment) ? 16777215 : segment, ptr0, len0, ptr1, len1);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _ZswapOutput.__wrap(ret[0]);
      }
      /**
       * @param {any} coin
       * @param {number | null | undefined} segment
       * @param {string} contract
       * @returns {ZswapOutput}
       */
      static newContractOwned(coin, segment, contract) {
        const ptr0 = passStringToWasm0(contract, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.zswapoutput_newContractOwned(coin, isLikeNone(segment) ? 16777215 : segment, ptr0, len0);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _ZswapOutput.__wrap(ret[0]);
      }
      /**
       * @returns {any}
       */
      get proof() {
        const ret = wasm.zswapoutput_proof(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @returns {Uint8Array}
       */
      serialize() {
        const ret = wasm.zswapoutput_serialize(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.zswapoutput_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) ZswapOutput.prototype[Symbol.dispose] = ZswapOutput.prototype.free;
    ZswapSecretKeys = class _ZswapSecretKeys {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_ZswapSecretKeys.prototype);
        obj.__wbg_ptr = ptr;
        ZswapSecretKeysFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ZswapSecretKeysFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_zswapsecretkeys_free(ptr, 0);
      }
      clear() {
        wasm.zswapsecretkeys_clear(this.__wbg_ptr);
      }
      /**
       * @returns {string}
       */
      get coinPublicKey() {
        let deferred2_0;
        let deferred2_1;
        try {
          const ret = wasm.zswapsecretkeys_coinPublicKey(this.__wbg_ptr);
          var ptr1 = ret[0];
          var len1 = ret[1];
          if (ret[3]) {
            ptr1 = 0;
            len1 = 0;
            throw takeFromExternrefTable0(ret[2]);
          }
          deferred2_0 = ptr1;
          deferred2_1 = len1;
          return getStringFromWasm0(ptr1, len1);
        } finally {
          wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
        }
      }
      /**
       * @returns {CoinSecretKey}
       */
      get coinSecretKey() {
        const ret = wasm.zswapsecretkeys_coinSecretKey(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return CoinSecretKey.__wrap(ret[0]);
      }
      /**
       * @returns {string}
       */
      get encryptionPublicKey() {
        let deferred2_0;
        let deferred2_1;
        try {
          const ret = wasm.zswapsecretkeys_encryptionPublicKey(this.__wbg_ptr);
          var ptr1 = ret[0];
          var len1 = ret[1];
          if (ret[3]) {
            ptr1 = 0;
            len1 = 0;
            throw takeFromExternrefTable0(ret[2]);
          }
          deferred2_0 = ptr1;
          deferred2_1 = len1;
          return getStringFromWasm0(ptr1, len1);
        } finally {
          wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
        }
      }
      /**
       * @returns {EncryptionSecretKey}
       */
      get encryptionSecretKey() {
        const ret = wasm.zswapsecretkeys_encryptionSecretKey(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return EncryptionSecretKey.__wrap(ret[0]);
      }
      /**
       * @param {Uint8Array} seed
       * @returns {ZswapSecretKeys}
       */
      static fromSeed(seed) {
        const ret = wasm.zswapsecretkeys_fromSeed(seed);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _ZswapSecretKeys.__wrap(ret[0]);
      }
      /**
       * @param {Uint8Array} seed
       * @returns {ZswapSecretKeys}
       */
      static fromSeedRng(seed) {
        const ret = wasm.zswapsecretkeys_fromSeedRng(seed);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _ZswapSecretKeys.__wrap(ret[0]);
      }
      constructor() {
        const ret = wasm.zswapsecretkeys_new();
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        ZswapSecretKeysFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
    };
    if (Symbol.dispose) ZswapSecretKeys.prototype[Symbol.dispose] = ZswapSecretKeys.prototype.free;
    ZswapStateChanges = class _ZswapStateChanges {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_ZswapStateChanges.prototype);
        obj.__wbg_ptr = ptr;
        ZswapStateChangesFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ZswapStateChangesFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_zswapstatechanges_free(ptr, 0);
      }
      /**
       * @param {string} source
       * @param {any[]} received_coins
       * @param {any[]} spent_coins
       */
      constructor(source, received_coins, spent_coins) {
        const ptr0 = passStringToWasm0(source, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayJsValueToWasm0(received_coins, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayJsValueToWasm0(spent_coins, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.zswapstatechanges_new(ptr0, len0, ptr1, len1, ptr2, len2);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        ZswapStateChangesFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @returns {Array<any>}
       */
      get receivedCoins() {
        const ret = wasm.zswapstatechanges_receivedCoins(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @returns {string}
       */
      get source() {
        let deferred2_0;
        let deferred2_1;
        try {
          const ret = wasm.zswapstatechanges_source(this.__wbg_ptr);
          var ptr1 = ret[0];
          var len1 = ret[1];
          if (ret[3]) {
            ptr1 = 0;
            len1 = 0;
            throw takeFromExternrefTable0(ret[2]);
          }
          deferred2_0 = ptr1;
          deferred2_1 = len1;
          return getStringFromWasm0(ptr1, len1);
        } finally {
          wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
        }
      }
      /**
       * @returns {Array<any>}
       */
      get spentCoins() {
        const ret = wasm.zswapstatechanges_spentCoins(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.zswapstatechanges_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) ZswapStateChanges.prototype[Symbol.dispose] = ZswapStateChanges.prototype.free;
    ZswapTransient = class _ZswapTransient {
      static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(_ZswapTransient.prototype);
        obj.__wbg_ptr = ptr;
        ZswapTransientFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
      }
      __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ZswapTransientFinalization.unregister(this);
        return ptr;
      }
      free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_zswaptransient_free(ptr, 0);
      }
      /**
       * @returns {string}
       */
      get commitment() {
        let deferred2_0;
        let deferred2_1;
        try {
          const ret = wasm.zswaptransient_commitment(this.__wbg_ptr);
          var ptr1 = ret[0];
          var len1 = ret[1];
          if (ret[3]) {
            ptr1 = 0;
            len1 = 0;
            throw takeFromExternrefTable0(ret[2]);
          }
          deferred2_0 = ptr1;
          deferred2_1 = len1;
          return getStringFromWasm0(ptr1, len1);
        } finally {
          wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
        }
      }
      /**
       * @returns {string | undefined}
       */
      get contractAddress() {
        const ret = wasm.zswaptransient_contractAddress(this.__wbg_ptr);
        if (ret[3]) {
          throw takeFromExternrefTable0(ret[2]);
        }
        let v1;
        if (ret[0] !== 0) {
          v1 = getStringFromWasm0(ret[0], ret[1]).slice();
          wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        }
        return v1;
      }
      /**
       * @param {string} proof_marker
       * @param {Uint8Array} raw
       * @returns {ZswapTransient}
       */
      static deserialize(proof_marker, raw) {
        const ptr0 = passStringToWasm0(proof_marker, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.zswaptransient_deserialize(ptr0, len0, raw);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _ZswapTransient.__wrap(ret[0]);
      }
      /**
       * @returns {any}
       */
      get inputProof() {
        const ret = wasm.zswaptransient_inputProof(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      constructor() {
        const ret = wasm.zswaptransient_new();
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0] >>> 0;
        ZswapTransientFinalization.register(this, this.__wbg_ptr, this);
        return this;
      }
      /**
       * @param {any} coin
       * @param {number | null | undefined} segment
       * @param {ZswapOutput} output
       * @returns {ZswapTransient}
       */
      static newFromContractOwnedOutput(coin, segment, output) {
        _assertClass(output, ZswapOutput);
        const ret = wasm.zswaptransient_newFromContractOwnedOutput(coin, isLikeNone(segment) ? 16777215 : segment, output.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return _ZswapTransient.__wrap(ret[0]);
      }
      /**
       * @returns {string}
       */
      get nullifier() {
        let deferred2_0;
        let deferred2_1;
        try {
          const ret = wasm.zswaptransient_nullifier(this.__wbg_ptr);
          var ptr1 = ret[0];
          var len1 = ret[1];
          if (ret[3]) {
            ptr1 = 0;
            len1 = 0;
            throw takeFromExternrefTable0(ret[2]);
          }
          deferred2_0 = ptr1;
          deferred2_1 = len1;
          return getStringFromWasm0(ptr1, len1);
        } finally {
          wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
        }
      }
      /**
       * @returns {any}
       */
      get outputProof() {
        const ret = wasm.zswaptransient_outputProof(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @returns {Uint8Array}
       */
      serialize() {
        const ret = wasm.zswaptransient_serialize(this.__wbg_ptr);
        if (ret[2]) {
          throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
      }
      /**
       * @param {boolean | null} [compact]
       * @returns {string}
       */
      toString(compact) {
        let deferred1_0;
        let deferred1_1;
        try {
          const ret = wasm.zswaptransient_toString(this.__wbg_ptr, isLikeNone(compact) ? 16777215 : compact ? 1 : 0);
          deferred1_0 = ret[0];
          deferred1_1 = ret[1];
          return getStringFromWasm0(ret[0], ret[1]);
        } finally {
          wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
      }
    };
    if (Symbol.dispose) ZswapTransient.prototype[Symbol.dispose] = ZswapTransient.prototype.free;
    __wbindgen_enum_ReadableStreamType = ["bytes"];
    AuthorizedClaimFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_authorizedclaim_free(ptr >>> 0, 1));
    BindingFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_binding_free(ptr >>> 0, 1));
    ChargedStateFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_chargedstate_free(ptr >>> 0, 1));
    ClaimRewardsTransactionFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_claimrewardstransaction_free(ptr >>> 0, 1));
    CoinSecretKeyFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_coinsecretkey_free(ptr >>> 0, 1));
    ContractCallFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_contractcall_free(ptr >>> 0, 1));
    ContractCallPrototypeFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_contractcallprototype_free(ptr >>> 0, 1));
    ContractDeployFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_contractdeploy_free(ptr >>> 0, 1));
    ContractMaintenanceAuthorityFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_contractmaintenanceauthority_free(ptr >>> 0, 1));
    ContractOperationFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_contractoperation_free(ptr >>> 0, 1));
    ContractOperationVersionFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_contractoperationversion_free(ptr >>> 0, 1));
    ContractOperationVersionedVerifierKeyFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_contractoperationversionedverifierkey_free(ptr >>> 0, 1));
    ContractStateFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_contractstate_free(ptr >>> 0, 1));
    CostModelFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_costmodel_free(ptr >>> 0, 1));
    DustActionsFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_dustactions_free(ptr >>> 0, 1));
    DustGenerationStateFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_dustgenerationstate_free(ptr >>> 0, 1));
    DustGenerationTreeInsertionPathFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_dustgenerationtreeinsertionpath_free(ptr >>> 0, 1));
    DustLocalStateFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_dustlocalstate_free(ptr >>> 0, 1));
    DustLocalStateWithChangesFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_dustlocalstatewithchanges_free(ptr >>> 0, 1));
    DustParametersFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_dustparameters_free(ptr >>> 0, 1));
    DustRegistrationFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_dustregistration_free(ptr >>> 0, 1));
    DustSecretKeyFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_dustsecretkey_free(ptr >>> 0, 1));
    DustSpendFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_dustspend_free(ptr >>> 0, 1));
    DustStateFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_duststate_free(ptr >>> 0, 1));
    DustStateChangesFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_duststatechanges_free(ptr >>> 0, 1));
    DustStateMerkleTreeCollapsedUpdateFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_duststatemerkletreecollapsedupdate_free(ptr >>> 0, 1));
    DustUtxoStateFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_dustutxostate_free(ptr >>> 0, 1));
    EncryptionSecretKeyFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_encryptionsecretkey_free(ptr >>> 0, 1));
    EventFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_event_free(ptr >>> 0, 1));
    IntentFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_intent_free(ptr >>> 0, 1));
    IntoUnderlyingByteSourceFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_intounderlyingbytesource_free(ptr >>> 0, 1));
    IntoUnderlyingSinkFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_intounderlyingsink_free(ptr >>> 0, 1));
    IntoUnderlyingSourceFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_intounderlyingsource_free(ptr >>> 0, 1));
    IrInsertFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_irinsert_free(ptr >>> 0, 1));
    IrRemoveFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_irremove_free(ptr >>> 0, 1));
    LedgerParametersFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_ledgerparameters_free(ptr >>> 0, 1));
    LedgerStateFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_ledgerstate_free(ptr >>> 0, 1));
    MaintenanceUpdateFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_maintenanceupdate_free(ptr >>> 0, 1));
    MerkleTreeCollapsedUpdateFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_merkletreecollapsedupdate_free(ptr >>> 0, 1));
    NoBindingFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_nobinding_free(ptr >>> 0, 1));
    NoProofFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_noproof_free(ptr >>> 0, 1));
    PreBindingFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_prebinding_free(ptr >>> 0, 1));
    PrePartitionContractCallFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_prepartitioncontractcall_free(ptr >>> 0, 1));
    PreProofFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_preproof_free(ptr >>> 0, 1));
    PreTranscriptFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_pretranscript_free(ptr >>> 0, 1));
    ProofFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_proof_free(ptr >>> 0, 1));
    QueryContextFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_querycontext_free(ptr >>> 0, 1));
    QueryResultsFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_queryresults_free(ptr >>> 0, 1));
    ReplaceAuthorityFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_replaceauthority_free(ptr >>> 0, 1));
    SignatureEnabledFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_signatureenabled_free(ptr >>> 0, 1));
    SignatureErasedFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_signatureerased_free(ptr >>> 0, 1));
    StateBoundedMerkleTreeFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_stateboundedmerkletree_free(ptr >>> 0, 1));
    StateMapFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_statemap_free(ptr >>> 0, 1));
    StateValueFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_statevalue_free(ptr >>> 0, 1));
    SystemTransactionFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_systemtransaction_free(ptr >>> 0, 1));
    TransactionFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_transaction_free(ptr >>> 0, 1));
    TransactionContextFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_transactioncontext_free(ptr >>> 0, 1));
    TransactionCostModelFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_transactioncostmodel_free(ptr >>> 0, 1));
    TransactionResultFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_transactionresult_free(ptr >>> 0, 1));
    TransactionShapeFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_transactionshape_free(ptr >>> 0, 1));
    UnshieldedOfferFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_unshieldedoffer_free(ptr >>> 0, 1));
    UtxoMetaFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_utxometa_free(ptr >>> 0, 1));
    UtxoStateFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_utxostate_free(ptr >>> 0, 1));
    VerifiedTransactionFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_verifiedtransaction_free(ptr >>> 0, 1));
    VerifierKeyInsertFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_verifierkeyinsert_free(ptr >>> 0, 1));
    VerifierKeyRemoveFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_verifierkeyremove_free(ptr >>> 0, 1));
    VmResultsFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_vmresults_free(ptr >>> 0, 1));
    VmStackFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_vmstack_free(ptr >>> 0, 1));
    WellFormedStrictnessFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_wellformedstrictness_free(ptr >>> 0, 1));
    ZswapChainStateFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_zswapchainstate_free(ptr >>> 0, 1));
    ZswapInputFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_zswapinput_free(ptr >>> 0, 1));
    ZswapLocalStateFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_zswaplocalstate_free(ptr >>> 0, 1));
    ZswapLocalStateWithChangesFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_zswaplocalstatewithchanges_free(ptr >>> 0, 1));
    ZswapOfferFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_zswapoffer_free(ptr >>> 0, 1));
    ZswapOutputFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_zswapoutput_free(ptr >>> 0, 1));
    ZswapSecretKeysFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_zswapsecretkeys_free(ptr >>> 0, 1));
    ZswapStateChangesFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_zswapstatechanges_free(ptr >>> 0, 1));
    ZswapTransientFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((ptr) => wasm.__wbg_zswaptransient_free(ptr >>> 0, 1));
    CLOSURE_DTORS = typeof FinalizationRegistry === "undefined" ? { register: () => {
    }, unregister: () => {
    } } : new FinalizationRegistry((state) => state.dtor(state.a, state.b));
    cachedDataViewMemory0 = null;
    cachedUint8ArrayMemory0 = null;
    cachedTextDecoder = new TextDecoder("utf-8", { ignoreBOM: true, fatal: true });
    cachedTextDecoder.decode();
    MAX_SAFARI_DECODE_BYTES = 2146435072;
    numBytesDecoded = 0;
    cachedTextEncoder = new TextEncoder();
    if (!("encodeInto" in cachedTextEncoder)) {
      cachedTextEncoder.encodeInto = function(arg, view) {
        const buf = cachedTextEncoder.encode(arg);
        view.set(buf);
        return {
          read: arg.length,
          written: buf.length
        };
      };
    }
    WASM_VECTOR_LEN = 0;
  }
});

// ../node_modules/@midnightntwrk/ledger-v9/midnight_ledger_wasm_v9.js
var wasm2;
var init_midnight_ledger_wasm_v9 = __esm({
  "../node_modules/@midnightntwrk/ledger-v9/midnight_ledger_wasm_v9.js"() {
    init_shim();
    wasm2 = __toESM(require_midnight_ledger_wasm_v9_bg(), 1);
    init_midnight_ledger_wasm_v9_bg();
    init_midnight_ledger_wasm_v9_bg();
    __wbg_set_wasm(wasm2);
    (void 0)();
  }
});

// ../node_modules/@midnightntwrk/midnight-js-types/dist/errors.js
var PROVIDER_ERROR_CODES, USAGE2, ENVIRONMENT2, TRANSIENT, UNCERTAIN, INTEGRITY2, INTERNAL2, PROVIDER_ERROR_CATEGORIES, PROVIDER_ERA_UNSUPPORTED, PRIVATE_STATE_NOT_SERIALIZABLE, INVALID_PROTOCOL_SCHEME, ARTIFACT_RUNTIME_VERSION_UNAVAILABLE, PRIVATE_STATE_EXPORT_FAILED, SIGNING_KEY_EXPORT_FAILED, PRIVATE_STATE_IMPORT_FAILED, EXPORT_DECRYPTION_FAILED, INVALID_EXPORT_FORMAT, IMPORT_CONFLICT, IMPORT_PASSWORD_INVALID, PRIVATE_STATE_DECRYPTION_FAILED, PRIVATE_STATE_STORAGE_FAILED, PRIVATE_STATE_LIMIT_EXCEEDED, ZK_ARTIFACT_FETCH_FAILED, ZK_ARTIFACT_NOT_SERVED, PROOF_SERVER_UNAVAILABLE, PROOF_SERVER_REFUSED, UNUSABLE_ERA_ENTRY, INVALID_TRANSACTION_HANDLE, TRANSACTION_ERA_MISMATCH, TRANSACTION_DECODER_MISSING, TRANSACTION_DECODE_FAILED, INVALID_LEDGER_STATE, LEDGER_STATE_DECODER_MISSING, LEDGER_STATE_DECODE_FAILED, WATCH_TIMED_OUT, PrivateStateExportError, SERIALIZATION_FAILURE_DESCRIPTIONS, PRIVATE_STATE_ROOT_PATH, PrivateStateSerializationError, SigningKeyExportError, PrivateStateImportError, ExportDecryptionError, InvalidExportFormatError, ImportConflictError, ImportPasswordValidationError, PrivateStateDecryptionError, PrivateStateStorageError, PrivateStateLimitExceededError;
var init_errors2 = __esm({
  "../node_modules/@midnightntwrk/midnight-js-types/dist/errors.js"() {
    init_shim();
    init_errors();
    PROVIDER_ERROR_CODES = Object.freeze({
      DECODER_ERA_UNSUPPORTED: "MIDNIGHT_JS_PR_DECODER_ERA_UNSUPPORTED",
      UNKNOWN_RECORD_ERA: "MIDNIGHT_JS_PR_UNKNOWN_RECORD_ERA",
      // Distinct from DECODER_ERA_UNSUPPORTED above, which belongs to the READ surface:
      // that one means "this record cannot be decoded", raised while decoding. This
      // one means "this provider does not serve that era", raised from its declaration
      // or from its method before any work.
      PROVIDER_ERA_UNSUPPORTED: "MIDNIGHT_JS_PR_PROVIDER_ERA_UNSUPPORTED",
      PRIVATE_STATE_NOT_SERIALIZABLE: "MIDNIGHT_JS_PR_PRIVATE_STATE_NOT_SERIALIZABLE",
      INVALID_PROTOCOL_SCHEME: "MIDNIGHT_JS_PR_INVALID_PROTOCOL_SCHEME",
      ARTIFACT_RUNTIME_VERSION_UNAVAILABLE: "MIDNIGHT_JS_PR_ARTIFACT_RUNTIME_VERSION_UNAVAILABLE",
      ZK_ARTIFACT_NOT_FOUND: "MIDNIGHT_JS_PR_ZK_ARTIFACT_NOT_FOUND",
      ZK_ARTIFACT_FETCH_FAILED: "MIDNIGHT_JS_PR_ZK_ARTIFACT_FETCH_FAILED",
      ZK_ARTIFACT_NOT_SERVED: "MIDNIGHT_JS_PR_ZK_ARTIFACT_NOT_SERVED",
      PROOF_SERVER_UNAVAILABLE: "MIDNIGHT_JS_PR_PROOF_SERVER_UNAVAILABLE",
      PROOF_SERVER_REFUSED: "MIDNIGHT_JS_PR_PROOF_SERVER_REFUSED",
      PRIVATE_STATE_EXPORT_FAILED: "MIDNIGHT_JS_PR_PRIVATE_STATE_EXPORT_FAILED",
      SIGNING_KEY_EXPORT_FAILED: "MIDNIGHT_JS_PR_SIGNING_KEY_EXPORT_FAILED",
      PRIVATE_STATE_IMPORT_FAILED: "MIDNIGHT_JS_PR_PRIVATE_STATE_IMPORT_FAILED",
      EXPORT_DECRYPTION_FAILED: "MIDNIGHT_JS_PR_EXPORT_DECRYPTION_FAILED",
      INVALID_EXPORT_FORMAT: "MIDNIGHT_JS_PR_INVALID_EXPORT_FORMAT",
      IMPORT_CONFLICT: "MIDNIGHT_JS_PR_IMPORT_CONFLICT",
      IMPORT_PASSWORD_INVALID: "MIDNIGHT_JS_PR_IMPORT_PASSWORD_INVALID",
      PRIVATE_STATE_DECRYPTION_FAILED: "MIDNIGHT_JS_PR_PRIVATE_STATE_DECRYPTION_FAILED",
      PRIVATE_STATE_STORAGE_FAILED: "MIDNIGHT_JS_PR_PRIVATE_STATE_STORAGE_FAILED",
      PRIVATE_STATE_LIMIT_EXCEEDED: "MIDNIGHT_JS_PR_PRIVATE_STATE_LIMIT_EXCEEDED",
      STORED_SIGNING_KEY_INVALID: "MIDNIGHT_JS_PR_STORED_SIGNING_KEY_INVALID",
      INDEXER_GRAPHQL_FAILED: "MIDNIGHT_JS_PR_INDEXER_GRAPHQL_FAILED",
      INDEXER_QUERY_FAILED: "MIDNIGHT_JS_PR_INDEXER_QUERY_FAILED",
      INDEXER_DATA_INVALID: "MIDNIGHT_JS_PR_INDEXER_DATA_INVALID",
      INDEXER_SUBSCRIPTION_DATA_INVALID: "MIDNIGHT_JS_PR_INDEXER_SUBSCRIPTION_DATA_INVALID",
      INDEXER_CONFIG_INVALID: "MIDNIGHT_JS_PR_INDEXER_CONFIG_INVALID",
      INDEXER_INVARIANT_VIOLATED: "MIDNIGHT_JS_PR_INDEXER_INVARIANT_VIOLATED",
      INDEXER_PAYLOAD_TOO_LARGE: "MIDNIGHT_JS_PR_INDEXER_PAYLOAD_TOO_LARGE",
      UNUSABLE_ERA_ENTRY: "MIDNIGHT_JS_PR_UNUSABLE_ERA_ENTRY",
      INVALID_TRANSACTION_HANDLE: "MIDNIGHT_JS_PR_INVALID_TRANSACTION_HANDLE",
      TRANSACTION_ERA_MISMATCH: "MIDNIGHT_JS_PR_TRANSACTION_ERA_MISMATCH",
      TRANSACTION_DECODER_MISSING: "MIDNIGHT_JS_PR_TRANSACTION_DECODER_MISSING",
      TRANSACTION_DECODE_FAILED: "MIDNIGHT_JS_PR_TRANSACTION_DECODE_FAILED",
      INVALID_LEDGER_STATE: "MIDNIGHT_JS_PR_INVALID_LEDGER_STATE",
      LEDGER_STATE_DECODER_MISSING: "MIDNIGHT_JS_PR_LEDGER_STATE_DECODER_MISSING",
      LEDGER_STATE_DECODE_FAILED: "MIDNIGHT_JS_PR_LEDGER_STATE_DECODE_FAILED",
      WATCH_TIMED_OUT: "MIDNIGHT_JS_PR_WATCH_TIMED_OUT"
    });
    ({ USAGE: USAGE2, ENVIRONMENT: ENVIRONMENT2, TRANSIENT, UNCERTAIN, INTEGRITY: INTEGRITY2, INTERNAL: INTERNAL2 } = MIDNIGHT_JS_ERROR_CATEGORIES);
    PROVIDER_ERROR_CATEGORIES = Object.freeze({
      [PROVIDER_ERROR_CODES.DECODER_ERA_UNSUPPORTED]: ENVIRONMENT2,
      [PROVIDER_ERROR_CODES.UNKNOWN_RECORD_ERA]: ENVIRONMENT2,
      [PROVIDER_ERROR_CODES.PROVIDER_ERA_UNSUPPORTED]: USAGE2,
      [PROVIDER_ERROR_CODES.PRIVATE_STATE_NOT_SERIALIZABLE]: USAGE2,
      [PROVIDER_ERROR_CODES.INVALID_PROTOCOL_SCHEME]: USAGE2,
      [PROVIDER_ERROR_CODES.ARTIFACT_RUNTIME_VERSION_UNAVAILABLE]: ENVIRONMENT2,
      [PROVIDER_ERROR_CODES.ZK_ARTIFACT_NOT_FOUND]: ENVIRONMENT2,
      [PROVIDER_ERROR_CODES.ZK_ARTIFACT_FETCH_FAILED]: TRANSIENT,
      [PROVIDER_ERROR_CODES.ZK_ARTIFACT_NOT_SERVED]: ENVIRONMENT2,
      [PROVIDER_ERROR_CODES.PROOF_SERVER_UNAVAILABLE]: TRANSIENT,
      [PROVIDER_ERROR_CODES.PROOF_SERVER_REFUSED]: ENVIRONMENT2,
      [PROVIDER_ERROR_CODES.PRIVATE_STATE_EXPORT_FAILED]: USAGE2,
      [PROVIDER_ERROR_CODES.SIGNING_KEY_EXPORT_FAILED]: USAGE2,
      [PROVIDER_ERROR_CODES.PRIVATE_STATE_IMPORT_FAILED]: INTEGRITY2,
      [PROVIDER_ERROR_CODES.EXPORT_DECRYPTION_FAILED]: INTEGRITY2,
      [PROVIDER_ERROR_CODES.INVALID_EXPORT_FORMAT]: INTEGRITY2,
      [PROVIDER_ERROR_CODES.IMPORT_CONFLICT]: USAGE2,
      [PROVIDER_ERROR_CODES.IMPORT_PASSWORD_INVALID]: USAGE2,
      [PROVIDER_ERROR_CODES.PRIVATE_STATE_DECRYPTION_FAILED]: INTEGRITY2,
      [PROVIDER_ERROR_CODES.PRIVATE_STATE_STORAGE_FAILED]: ENVIRONMENT2,
      [PROVIDER_ERROR_CODES.PRIVATE_STATE_LIMIT_EXCEEDED]: USAGE2,
      [PROVIDER_ERROR_CODES.STORED_SIGNING_KEY_INVALID]: INTEGRITY2,
      [PROVIDER_ERROR_CODES.INDEXER_GRAPHQL_FAILED]: ENVIRONMENT2,
      [PROVIDER_ERROR_CODES.INDEXER_QUERY_FAILED]: TRANSIENT,
      [PROVIDER_ERROR_CODES.INDEXER_DATA_INVALID]: INTEGRITY2,
      [PROVIDER_ERROR_CODES.INDEXER_SUBSCRIPTION_DATA_INVALID]: INTEGRITY2,
      [PROVIDER_ERROR_CODES.INDEXER_CONFIG_INVALID]: USAGE2,
      [PROVIDER_ERROR_CODES.INDEXER_INVARIANT_VIOLATED]: INTERNAL2,
      [PROVIDER_ERROR_CODES.INDEXER_PAYLOAD_TOO_LARGE]: INTEGRITY2,
      [PROVIDER_ERROR_CODES.UNUSABLE_ERA_ENTRY]: USAGE2,
      [PROVIDER_ERROR_CODES.INVALID_TRANSACTION_HANDLE]: USAGE2,
      [PROVIDER_ERROR_CODES.TRANSACTION_ERA_MISMATCH]: USAGE2,
      [PROVIDER_ERROR_CODES.TRANSACTION_DECODER_MISSING]: USAGE2,
      [PROVIDER_ERROR_CODES.TRANSACTION_DECODE_FAILED]: INTEGRITY2,
      [PROVIDER_ERROR_CODES.INVALID_LEDGER_STATE]: USAGE2,
      [PROVIDER_ERROR_CODES.LEDGER_STATE_DECODER_MISSING]: USAGE2,
      [PROVIDER_ERROR_CODES.LEDGER_STATE_DECODE_FAILED]: INTEGRITY2,
      [PROVIDER_ERROR_CODES.WATCH_TIMED_OUT]: UNCERTAIN
    });
    ({ PROVIDER_ERA_UNSUPPORTED, PRIVATE_STATE_NOT_SERIALIZABLE, INVALID_PROTOCOL_SCHEME, ARTIFACT_RUNTIME_VERSION_UNAVAILABLE, PRIVATE_STATE_EXPORT_FAILED, SIGNING_KEY_EXPORT_FAILED, PRIVATE_STATE_IMPORT_FAILED, EXPORT_DECRYPTION_FAILED, INVALID_EXPORT_FORMAT, IMPORT_CONFLICT, IMPORT_PASSWORD_INVALID, PRIVATE_STATE_DECRYPTION_FAILED, PRIVATE_STATE_STORAGE_FAILED, PRIVATE_STATE_LIMIT_EXCEEDED, ZK_ARTIFACT_FETCH_FAILED, ZK_ARTIFACT_NOT_SERVED, PROOF_SERVER_UNAVAILABLE, PROOF_SERVER_REFUSED, UNUSABLE_ERA_ENTRY, INVALID_TRANSACTION_HANDLE, TRANSACTION_ERA_MISMATCH, TRANSACTION_DECODER_MISSING, TRANSACTION_DECODE_FAILED, INVALID_LEDGER_STATE, LEDGER_STATE_DECODER_MISSING, LEDGER_STATE_DECODE_FAILED, WATCH_TIMED_OUT } = PROVIDER_ERROR_CODES);
    PrivateStateExportError = class extends MidnightJsError {
      code = PRIVATE_STATE_EXPORT_FAILED;
      category = PROVIDER_ERROR_CATEGORIES[PRIVATE_STATE_EXPORT_FAILED];
      constructor(message, options) {
        super(message, options);
        this.name = "PrivateStateExportError";
      }
    };
    SERIALIZATION_FAILURE_DESCRIPTIONS = Object.freeze({
      function: "is a function, and a live function cannot be stored",
      symbol: "is a symbol, which storage discards",
      symbol_keyed_property: "has symbol-keyed properties, which storage discards",
      class_instance: "is an instance of a type storage cannot restore: it would be read back without its prototype, and so without its methods",
      binary_buffer: "is an ArrayBuffer or a DataView, which storage writes as an empty object; convert it first, with Buffer.from(buffer) or new Uint8Array(buffer)",
      invalid_date: "is an invalid Date, which storage writes as null",
      sparse_array: "is a sparse array, whose holes storage writes as null",
      dropped_property: "is an own property that storage does not persist"
    });
    PRIVATE_STATE_ROOT_PATH = "<root>";
    PrivateStateSerializationError = class extends MidnightJsError {
      path;
      reason;
      privateStateId;
      code = PRIVATE_STATE_NOT_SERIALIZABLE;
      category = PROVIDER_ERROR_CATEGORIES[PRIVATE_STATE_NOT_SERIALIZABLE];
      /**
       * @param path Where the offending value sits inside the private state, as a
       *             property path (`registry.findPathForLeaf`, `witnesses[1]`), or
       *             {@link PRIVATE_STATE_ROOT_PATH} for the private state itself.
       * @param reason What storage would do to it.
       * @param privateStateId The state being written, when the caller knows it.
       */
      constructor(path, reason, privateStateId) {
        super(`Private state at '${path}' ${SERIALIZATION_FAILURE_DESCRIPTIONS[reason]}. ` + (privateStateId === void 0 ? "" : `Writing private state '${privateStateId}'. `) + "Private state must be plain data; nothing was written.");
        this.path = path;
        this.reason = reason;
        this.privateStateId = privateStateId;
        this.name = "PrivateStateSerializationError";
      }
    };
    SigningKeyExportError = class extends MidnightJsError {
      code = SIGNING_KEY_EXPORT_FAILED;
      category = PROVIDER_ERROR_CATEGORIES[SIGNING_KEY_EXPORT_FAILED];
      constructor(message, options) {
        super(message, options);
        this.name = "SigningKeyExportError";
      }
    };
    PrivateStateImportError = class extends MidnightJsError {
      cause;
      code = PRIVATE_STATE_IMPORT_FAILED;
      category = PROVIDER_ERROR_CATEGORIES[PRIVATE_STATE_IMPORT_FAILED];
      constructor(message, cause) {
        super(message);
        this.cause = cause;
        this.name = "PrivateStateImportError";
      }
    };
    ExportDecryptionError = class extends PrivateStateImportError {
      code = EXPORT_DECRYPTION_FAILED;
      category = PROVIDER_ERROR_CATEGORIES[EXPORT_DECRYPTION_FAILED];
      constructor() {
        super("Failed to decrypt export data. The password may be incorrect or the data may be corrupted.", "decryption_failed");
        this.name = "ExportDecryptionError";
      }
    };
    InvalidExportFormatError = class extends PrivateStateImportError {
      code = INVALID_EXPORT_FORMAT;
      category = PROVIDER_ERROR_CATEGORIES[INVALID_EXPORT_FORMAT];
      constructor(message = "Invalid export format") {
        super(message, "invalid_format");
        this.name = "InvalidExportFormatError";
      }
    };
    ImportConflictError = class extends PrivateStateImportError {
      conflictCount;
      code = IMPORT_CONFLICT;
      category = PROVIDER_ERROR_CATEGORIES[IMPORT_CONFLICT];
      constructor(conflictCount, entityName = "private state") {
        super(`Import conflicts with ${conflictCount} existing ${entityName}${conflictCount === 1 ? "" : "s"}`, "conflict");
        this.conflictCount = conflictCount;
        this.name = "ImportConflictError";
      }
    };
    ImportPasswordValidationError = class extends PrivateStateImportError {
      passwordError;
      code = IMPORT_PASSWORD_INVALID;
      category = PROVIDER_ERROR_CATEGORIES[IMPORT_PASSWORD_INVALID];
      constructor(passwordError) {
        super(passwordError.message, "invalid_password");
        this.passwordError = passwordError;
        this.name = "ImportPasswordValidationError";
      }
    };
    PrivateStateDecryptionError = class extends MidnightJsError {
      reason;
      code = PRIVATE_STATE_DECRYPTION_FAILED;
      category = PROVIDER_ERROR_CATEGORIES[PRIVATE_STATE_DECRYPTION_FAILED];
      constructor(message, reason, options) {
        super(message, options);
        this.reason = reason;
        this.name = "PrivateStateDecryptionError";
      }
    };
    PrivateStateStorageError = class extends MidnightJsError {
      code = PRIVATE_STATE_STORAGE_FAILED;
      category = PROVIDER_ERROR_CATEGORIES[PRIVATE_STATE_STORAGE_FAILED];
      closeError;
      constructor(message, options) {
        super(message, options?.cause === void 0 ? void 0 : { cause: options.cause });
        this.name = "PrivateStateStorageError";
        if (options?.closeError !== void 0) {
          this.closeError = options.closeError;
        }
      }
    };
    PrivateStateLimitExceededError = class extends MidnightJsError {
      code = PRIVATE_STATE_LIMIT_EXCEEDED;
      category = PROVIDER_ERROR_CATEGORIES[PRIVATE_STATE_LIMIT_EXCEEDED];
      constructor(message, options) {
        super(message, options);
        this.name = "PrivateStateLimitExceededError";
      }
    };
  }
});

// ../node_modules/@midnightntwrk/midnight-js-types/dist/index.js
var PROVIDERS_IN_PIPELINE_ORDER, MARKERS, LogLevel, MAX_EXPORT_STATES, MAX_EXPORT_SIGNING_KEYS;
var init_dist = __esm({
  "../node_modules/@midnightntwrk/midnight-js-types/dist/index.js"() {
    init_shim();
    init_errors2();
    init_errors2();
    PROVIDERS_IN_PIPELINE_ORDER = Object.freeze([
      ["proofProvider", "proveTx"],
      ["walletProvider", "balanceTx"],
      ["midnightProvider", "submitTx"]
    ]);
    MARKERS = Object.freeze({
      Unproven: ["signature", "pre-proof", "pre-binding"],
      Unbound: ["signature", "proof", "pre-binding"],
      Finalized: ["signature", "proof", "binding"]
    });
    (function(LogLevel2) {
      LogLevel2["INFO"] = "info";
      LogLevel2["WARN"] = "warn";
      LogLevel2["ERROR"] = "error";
      LogLevel2["FATAL"] = "fatal";
      LogLevel2["DEBUG"] = "debug";
      LogLevel2["TRACE"] = "trace";
    })(LogLevel || (LogLevel = {}));
    MAX_EXPORT_STATES = 1e4;
    MAX_EXPORT_SIGNING_KEYS = 1e4;
  }
});

// ../node_modules/@scure/base/index.js
function isBytes2(a) {
  return a instanceof Uint8Array || ArrayBuffer.isView(a) && a.constructor.name === "Uint8Array" && "BYTES_PER_ELEMENT" in a && a.BYTES_PER_ELEMENT === 1;
}
function abytes2(b) {
  if (!isBytes2(b))
    throw new TypeError("Uint8Array expected");
}
function isArrayOf(isString, arr) {
  if (!Array.isArray(arr))
    return false;
  if (arr.length === 0)
    return true;
  if (isString) {
    return arr.every((item) => typeof item === "string");
  } else {
    return arr.every((item) => Number.isSafeInteger(item));
  }
}
function afn(input) {
  if (typeof input !== "function")
    throw new TypeError("function expected");
  return true;
}
function astr(label, input) {
  if (typeof input !== "string")
    throw new TypeError(`${label}: string expected`);
  return true;
}
function anumber2(n, title = "number") {
  if (typeof n !== "number")
    throw new TypeError(`${title}: expected number, got ${typeof n}`);
  if (!Number.isSafeInteger(n))
    throw new RangeError(`${title}: expected safe integer, got ${n}`);
}
function anumArr(label, input) {
  if (!isArrayOf(false, input))
    throw new TypeError(`${label}: array of numbers expected`);
}
function u8ToNumArr(u82, len = u82.length) {
  const res = new Array(len);
  for (let i = 0; i < len; i++)
    res[i] = u82[i];
  return res;
}
function charcodesToString(codes) {
  const len = codes.length;
  if (asciiDecoder !== void 0 && len >= 12)
    return asciiDecoder.decode(codes);
  if (len <= B2S_CHUNK)
    return String.fromCharCode.apply(null, codes);
  let res = "";
  for (let i = 0; i < len; i += B2S_CHUNK)
    res += String.fromCharCode.apply(null, codes.subarray(i, i + B2S_CHUNK));
  return res;
}
function radix2(bits) {
  anumber2(bits);
  if (bits <= 0 || bits > 8)
    throw new RangeError("radix2: bits should be in (0..8]");
  const mask = powers[bits] - 1;
  return {
    encode: (bytes) => {
      abytes2(bytes);
      const len = bytes.length;
      const res = new Uint8Array(Math.ceil(len * 8 / bits));
      let carry = 0;
      let pos = 0;
      let j = 0;
      for (let i = 0; i < len; ) {
        if (i + 2 < len) {
          carry = carry << 24 | bytes[i] << 16 | bytes[i + 1] << 8 | bytes[i + 2];
          pos += 24;
          i += 3;
        } else {
          carry = (carry << 8 | bytes[i]) & 65535;
          pos += 8;
          i++;
        }
        for (; ; ) {
          pos -= bits;
          res[j++] = carry >> pos & mask;
          if (pos < bits)
            break;
        }
      }
      if (pos > 0)
        res[j] = carry << bits - pos & mask;
      return res;
    },
    decode: (digits2) => {
      const len = digits2.length;
      const res = new Uint8Array(Math.floor(len * bits / 8));
      let carry = 0;
      let pos = 0;
      let j = 0;
      for (let i = 0; i < len; i++) {
        carry = (carry << bits | digits2[i]) & 65535;
        pos += bits;
        for (; pos >= 8; pos -= 8)
          res[j++] = carry >> pos - 8 & 255;
      }
      carry = carry << 8 - pos & 255;
      if (pos >= bits)
        throw new Error("Excess padding");
      if (carry > 0)
        throw new Error(`Non-zero padding: ${carry}`);
      return res;
    }
  };
}
function alphabet(letters, aliases) {
  const len = letters.length;
  if (len > 128)
    throw new Error("alphabet: max 128 letters");
  const encTable = new Uint8Array(len);
  const decTable = new Int8Array(128).fill(-1);
  for (let i = 0; i < len; i++) {
    const code = letters.charCodeAt(i);
    if (letters.codePointAt(i) !== code || code > 127)
      throw new Error("alphabet: single-char ASCII letters only");
    encTable[i] = code;
    decTable[code] = i;
  }
  if (aliases !== void 0) {
    for (const alias of Object.keys(aliases)) {
      const code = alias.charCodeAt(0);
      const target = decTable[aliases[alias].charCodeAt(0)];
      if (alias.length !== 1 || code > 127 || target === void 0 || target === -1)
        throw new Error(`alphabet: invalid alias ${alias}`);
      decTable[code] = target;
    }
  }
  return {
    encode: (digits2) => {
      const codes = new Uint8Array(digits2.length);
      for (let i = 0; i < digits2.length; i++) {
        const d = digits2[i];
        const code = encTable[d];
        if (code === void 0)
          throw new Error(`alphabet.encode: invalid digit ${d}`);
        codes[i] = code;
      }
      return charcodesToString(codes);
    },
    decode: (input) => {
      astr("decode", input);
      const slen = input.length;
      const digits2 = new Uint8Array(slen);
      for (let i = 0; i < slen; i++) {
        const code = input.charCodeAt(i);
        const digit = code < 128 ? decTable[code] : -1;
        if (digit === -1)
          throw new Error(`Unknown letter "${input[i]}". Allowed: ${letters}`);
        digits2[i] = digit;
      }
      return digits2;
    }
  };
}
function unsafeWrapper(fn) {
  afn(fn);
  return function(...args) {
    try {
      return fn.apply(null, args);
    } catch (e) {
    }
  };
}
function assertBech32Printable(label, value) {
  for (let i = 0; i < value.length; i++) {
    const c = value.charCodeAt(i);
    if (c < 33 || c > 126)
      throw new Error(`${label}: printable ASCII expected`);
  }
}
function wordsToU8(words) {
  const len = words.length;
  const res = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    const w = words[i];
    if (w < 0 || w >= 32)
      throw new Error(`alphabet.encode: invalid digit ${w}`);
    res[i] = w;
  }
  return res;
}
function bech32Polymod(pre) {
  const b = pre >> 25;
  let chk = (pre & 33554431) << 5;
  for (let i = 0; i < POLYMOD_GENERATORS.length; i++) {
    if ((b >> i & 1) === 1)
      chk ^= POLYMOD_GENERATORS[i];
  }
  return chk;
}
function bechChecksum(prefix, words, encodingConst = 1) {
  const len = prefix.length;
  let chk = 1;
  for (let i = 0; i < len; i++) {
    const c = prefix.charCodeAt(i);
    if (c < 33 || c > 126)
      throw new Error(`Invalid prefix (${prefix})`);
    chk = bech32Polymod(chk) ^ c >> 5;
  }
  chk = bech32Polymod(chk);
  for (let i = 0; i < len; i++)
    chk = bech32Polymod(chk) ^ prefix.charCodeAt(i) & 31;
  for (let v of words)
    chk = bech32Polymod(chk) ^ v;
  for (let i = 0; i < 6; i++)
    chk = bech32Polymod(chk);
  chk ^= encodingConst;
  const sum = new Uint8Array(6);
  for (let i = 0; i < 6; i++)
    sum[i] = chk >>> 5 * (5 - i) & 31;
  return BECH_ALPHABET.encode(sum);
}
function genBech32(encoding) {
  const ENCODING_CONST = encoding === "bech32" ? 1 : 734539939;
  const _words = radix2(5);
  const toWords = (from) => {
    abytes2(from);
    const len = from.length;
    const res = new Array(Math.ceil(len * 8 / 5));
    let carry = 0;
    let pos = 0;
    let j = 0;
    for (let i = 0; i < len; i++) {
      carry = carry << 8 | from[i];
      pos += 8;
      for (; pos >= 5; pos -= 5)
        res[j++] = carry >> pos - 5 & 31;
    }
    if (pos > 0)
      res[j] = carry << 5 - pos & 31;
    return res;
  };
  const fromWords = (to) => {
    anumArr("radix2.decode", to);
    const len = to.length;
    const digits2 = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      const w = to[i];
      if (w < 0 || w >= 32)
        throw new Error(`convertRadix2: invalid word=${w}`);
      digits2[i] = w;
    }
    return _words.decode(digits2);
  };
  const fromWordsUnsafe = unsafeWrapper(fromWords);
  function encode(prefix, words, limit = 90) {
    astr("bech32.encode prefix", prefix);
    if (limit !== false)
      anumber2(limit, "limit");
    if (isBytes2(words))
      words = u8ToNumArr(words);
    anumArr("bech32.encode", words);
    const plen = prefix.length;
    if (plen === 0)
      throw new TypeError(`Invalid prefix length ${plen}`);
    const actualLength = plen + 7 + words.length;
    if (limit !== false && actualLength > limit)
      throw new TypeError(`Length ${actualLength} exceeds limit ${limit}`);
    assertBech32Printable("bech32.encode prefix", prefix);
    const lowered = prefix.toLowerCase();
    const sum = bechChecksum(lowered, words, ENCODING_CONST);
    return `${lowered}1${BECH_ALPHABET.encode(wordsToU8(words))}${sum}`;
  }
  function decode(str, limit = 90) {
    astr("bech32.decode input", str);
    if (limit !== false)
      anumber2(limit, "limit");
    const slen = str.length;
    if (slen < 8 || limit !== false && slen > limit)
      throw new TypeError(`invalid string length ${slen}, expected (8..${limit})`);
    const lowered = str.toLowerCase();
    if (str !== lowered) {
      if (!BECH_UPPERCASE_PRINTABLE.test(str)) {
        assertBech32Printable("bech32.decode input", str);
        throw new Error(`mixed-case string not allowed`);
      }
    }
    const sepIndex = lowered.lastIndexOf("1");
    if (sepIndex === 0 || sepIndex === -1)
      throw new Error(`invalid separator "1"`);
    const prefix = lowered.slice(0, sepIndex);
    const data = lowered.slice(sepIndex + 1);
    if (data.length < 6)
      throw new Error("invalid data length");
    const digits2 = BECH_ALPHABET.decode(data);
    const words = u8ToNumArr(digits2, digits2.length - 6);
    const sum = bechChecksum(prefix, words, ENCODING_CONST);
    if (!data.endsWith(sum))
      throw new Error(`Invalid checksum in ${str}`);
    return { prefix, words };
  }
  const decodeUnsafe = unsafeWrapper(decode);
  function decodeToBytes(str, limit = 90) {
    const { prefix, words } = decode(str, limit);
    return {
      prefix,
      words,
      bytes: fromWords(words)
    };
  }
  function encodeFromBytes(prefix, bytes) {
    return encode(prefix, toWords(bytes));
  }
  return {
    encode,
    decode,
    encodeFromBytes,
    decodeToBytes,
    decodeUnsafe,
    fromWords,
    fromWordsUnsafe,
    toWords
  };
}
var freeze, powers, asciiDecoder, B2S_CHUNK, BECH_ALPHABET, BECH_UPPERCASE_PRINTABLE, POLYMOD_GENERATORS, bech32m;
var init_base = __esm({
  "../node_modules/@scure/base/index.js"() {
    init_shim();
    freeze = (fn) => Object.freeze(fn());
    powers = /* @__PURE__ */ (() => {
      let res = [];
      for (let i = 0; i < 40; i++)
        res.push(2 ** i);
      return res;
    })();
    asciiDecoder = /* @__PURE__ */ (() => {
      try {
        const decoder = new TextDecoder();
        return decoder.decode(Uint8Array.of(65, 48, 43, 127)) === "A0+\x7F" ? decoder : void 0;
      } catch (e) {
        return void 0;
      }
    })();
    B2S_CHUNK = 8192;
    BECH_ALPHABET = /* @__PURE__ */ alphabet("qpzry9x8gf2tvdw0s3jn54khce6mua7l");
    BECH_UPPERCASE_PRINTABLE = /^[\x21-\x60\x7b-\x7e]+$/;
    POLYMOD_GENERATORS = [996825010, 642813549, 513874426, 1027748829, 705979059];
    bech32m = /* @__PURE__ */ freeze(() => genBech32("bech32m"));
  }
});

// ../node_modules/@subsquid/scale-codec/lib/types.js
var require_types = __commonJS({
  "../node_modules/@subsquid/scale-codec/lib/types.js"(exports) {
    "use strict";
    init_shim();
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.TypeKind = void 0;
    var TypeKind;
    (function(TypeKind2) {
      TypeKind2[TypeKind2["Primitive"] = 0] = "Primitive";
      TypeKind2[TypeKind2["Compact"] = 1] = "Compact";
      TypeKind2[TypeKind2["Sequence"] = 2] = "Sequence";
      TypeKind2[TypeKind2["BitSequence"] = 3] = "BitSequence";
      TypeKind2[TypeKind2["Array"] = 4] = "Array";
      TypeKind2[TypeKind2["Tuple"] = 5] = "Tuple";
      TypeKind2[TypeKind2["Composite"] = 6] = "Composite";
      TypeKind2[TypeKind2["Variant"] = 7] = "Variant";
      TypeKind2[TypeKind2["Option"] = 8] = "Option";
      TypeKind2[TypeKind2["DoNotConstruct"] = 9] = "DoNotConstruct";
      TypeKind2[TypeKind2["BooleanOption"] = 10] = "BooleanOption";
      TypeKind2[TypeKind2["Bytes"] = 11] = "Bytes";
      TypeKind2[TypeKind2["BytesArray"] = 12] = "BytesArray";
      TypeKind2[TypeKind2["HexBytes"] = 13] = "HexBytes";
      TypeKind2[TypeKind2["HexBytesArray"] = 14] = "HexBytesArray";
      TypeKind2[TypeKind2["Struct"] = 15] = "Struct";
    })(TypeKind || (exports.TypeKind = TypeKind = {}));
  }
});

// assert-stub.js
var assert_stub_exports = {};
__export(assert_stub_exports, {
  default: () => assert
});
function assert(c, m) {
  if (!c) throw new Error(m || "assert");
}
var init_assert_stub = __esm({
  "assert-stub.js"() {
    "use strict";
    init_shim();
    assert.ok = assert;
  }
});

// ../node_modules/@subsquid/util-internal-hex/lib/hex.js
var require_hex = __commonJS({
  "../node_modules/@subsquid/util-internal-hex/lib/hex.js"(exports) {
    "use strict";
    init_shim();
    var __importDefault = exports && exports.__importDefault || function(mod) {
      return mod && mod.__esModule ? mod : { "default": mod };
    };
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.toHex = toHex;
    exports.isHex = isHex;
    exports.decodeHex = decodeHex;
    var assert_1 = __importDefault((init_assert_stub(), __toCommonJS(assert_stub_exports)));
    function toHex(data, offset = 0, size = data.length - offset) {
      return `0x${Buffer.from(data.buffer, data.byteOffset + offset, size).toString("hex")}`;
    }
    function isHex(value) {
      return typeof value == "string" && value.length % 2 == 0 && /^0x[a-f\d]*$/i.test(value);
    }
    function decodeHex(value) {
      (0, assert_1.default)(isHex(value));
      return Buffer.from(value.slice(2), "hex");
    }
  }
});

// ../node_modules/@subsquid/scale-codec/lib/util.js
var require_util = __commonJS({
  "../node_modules/@subsquid/scale-codec/lib/util.js"(exports) {
    "use strict";
    init_shim();
    var __importDefault = exports && exports.__importDefault || function(mod) {
      return mod && mod.__esModule ? mod : { "default": mod };
    };
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.isObject = exports.unsignedIntByteLength = exports.UTF8_ENCODER = exports.UTF8_DECODER = exports.toUnsignedBigInt = exports.toSignedBigInt = exports.checkUnsignedBigInt = exports.checkUnsignedInt = exports.checkSignedBigInt = exports.checkSignedInt = exports.throwUnexpectedCase = exports.assertNotNull = void 0;
    var assert_1 = __importDefault((init_assert_stub(), __toCommonJS(assert_stub_exports)));
    function assertNotNull(val, msg) {
      (0, assert_1.default)(val != null, msg);
      return val;
    }
    exports.assertNotNull = assertNotNull;
    function throwUnexpectedCase(val) {
      throw new Error(val ? `Unexpected case: ${val}` : `Unexpected case`);
    }
    exports.throwUnexpectedCase = throwUnexpectedCase;
    function checkInt(val, sign, bitSize, min, max) {
      let ok = Number.isInteger(val) && min <= val && max >= val;
      if (!ok)
        throw new Error(`Invalid ${sign}${bitSize}: ${val}`);
    }
    function checkBigInt(val, sign, bitSize, min, max) {
      let ok = typeof val == "bigint" && min <= val && max >= val;
      if (!ok)
        throw new Error(`Invalid ${sign}${bitSize}: ${val}`);
    }
    function checkSignedInt(val, bitSize) {
      let min;
      let max;
      switch (bitSize) {
        case 8:
          min = -128;
          max = 127;
          break;
        case 16:
          min = -32768;
          max = 32767;
          break;
        case 32:
          min = -2147483648;
          max = 2147483647;
          break;
        default:
          throwUnexpectedCase(bitSize);
      }
      checkInt(val, "I", bitSize, min, max);
    }
    exports.checkSignedInt = checkSignedInt;
    function checkSignedBigInt(val, bitSize) {
      let min;
      let max;
      switch (bitSize) {
        case 64:
          min = -(2n ** 63n);
          max = 2n ** 63n - 1n;
          break;
        case 128:
          min = -(2n ** 127n);
          max = 2n ** 127n - 1n;
          break;
        case 256:
          min = -(2n ** 255n);
          max = 2n ** 255n - 1n;
          break;
        default:
          throwUnexpectedCase(bitSize);
      }
      checkBigInt(val, "I", bitSize, min, max);
    }
    exports.checkSignedBigInt = checkSignedBigInt;
    function checkUnsignedInt(val, bitSize) {
      let max;
      switch (bitSize) {
        case 8:
          max = 255;
          break;
        case 16:
          max = 65535;
          break;
        case 32:
          max = 4294967295;
          break;
        default:
          throwUnexpectedCase(bitSize);
      }
      checkInt(val, "U", bitSize, 0, max);
    }
    exports.checkUnsignedInt = checkUnsignedInt;
    function checkUnsignedBigInt(val, bitSize) {
      let max;
      switch (bitSize) {
        case 64:
          max = 0xffffffffffffffffn;
          break;
        case 128:
          max = 2n ** 128n - 1n;
          break;
        case 256:
          max = 2n ** 256n - 1n;
          break;
        default:
          throwUnexpectedCase(bitSize);
      }
      checkBigInt(val, "U", bitSize, 0n, max);
    }
    exports.checkUnsignedBigInt = checkUnsignedBigInt;
    function toSignedBigInt(val, bitSize) {
      (0, assert_1.default)(typeof val == "string" || typeof val == "number");
      val = BigInt(val);
      checkSignedBigInt(val, bitSize);
      return val;
    }
    exports.toSignedBigInt = toSignedBigInt;
    function toUnsignedBigInt(val, bitSize) {
      (0, assert_1.default)(typeof val == "string" || typeof val == "number");
      val = BigInt(val);
      checkUnsignedBigInt(val, bitSize);
      return val;
    }
    exports.toUnsignedBigInt = toUnsignedBigInt;
    exports.UTF8_DECODER = new TextDecoder("utf-8", {
      fatal: true,
      ignoreBOM: false
    });
    exports.UTF8_ENCODER = new TextEncoder();
    function unsignedIntByteLength(val) {
      let len = 0;
      while (val > 0n) {
        val = val >> 8n;
        len += 1;
      }
      return len;
    }
    exports.unsignedIntByteLength = unsignedIntByteLength;
    function isObject(value) {
      return value != null && typeof value == "object";
    }
    exports.isObject = isObject;
  }
});

// ../node_modules/@subsquid/scale-codec/lib/src.js
var require_src = __commonJS({
  "../node_modules/@subsquid/scale-codec/lib/src.js"(exports) {
    "use strict";
    init_shim();
    var __importDefault = exports && exports.__importDefault || function(mod) {
      return mod && mod.__esModule ? mod : { "default": mod };
    };
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.Src = void 0;
    var util_internal_hex_1 = require_hex();
    var assert_1 = __importDefault((init_assert_stub(), __toCommonJS(assert_stub_exports)));
    var util_1 = require_util();
    var Src2 = class {
      constructor(buf) {
        this.idx = 0;
        if (typeof buf == "string") {
          this.buf = (0, util_internal_hex_1.decodeHex)(buf);
        } else {
          this.buf = buf;
        }
      }
      byte() {
        let b = this.buf[this.idx];
        if (b === void 0) {
          throw eof();
        }
        this.idx += 1;
        return b;
      }
      i8() {
        let b = this.byte();
        return b | (b & 2 ** 7) * 33554430;
      }
      u8() {
        return this.byte();
      }
      i16() {
        let val = this.u16();
        return val | (val & 2 ** 15) * 131070;
      }
      u16() {
        let first = this.byte();
        let last = this.byte();
        return first + last * 2 ** 8;
      }
      i32() {
        return this.byte() + this.byte() * 2 ** 8 + this.byte() * 2 ** 16 + (this.byte() << 24);
      }
      u32() {
        return this.byte() + this.byte() * 2 ** 8 + this.byte() * 2 ** 16 + this.byte() * 2 ** 24;
      }
      i64() {
        let lo = this.u32();
        let hi = this.i32();
        return BigInt(lo) + (BigInt(hi) << 32n);
      }
      u64() {
        let lo = this.u32();
        let hi = this.u32();
        return BigInt(lo) + (BigInt(hi) << 32n);
      }
      i128() {
        let lo = this.u64();
        let hi = this.i64();
        return lo + (hi << 64n);
      }
      u128() {
        let lo = this.u64();
        let hi = this.u64();
        return lo + (hi << 64n);
      }
      i256() {
        let lo = this.u128();
        let hi = this.i128();
        return lo + (hi << 128n);
      }
      u256() {
        let lo = this.u128();
        let hi = this.u128();
        return lo + (hi << 128n);
      }
      compact() {
        let b = this.byte();
        let mode = b & 3;
        switch (mode) {
          case 0:
            return b >> 2;
          case 1:
            return (b >> 2) + this.byte() * 2 ** 6;
          case 2:
            return (b >> 2) + this.byte() * 2 ** 6 + this.byte() * 2 ** 14 + this.byte() * 2 ** 22;
          case 3:
            return this.bigCompact(b >> 2);
          default:
            throw new Error("Reached unreachable statement");
        }
      }
      bigCompact(len) {
        let i = this.u32();
        switch (len) {
          case 0:
            return i;
          case 1:
            return i + this.byte() * 2 ** 32;
          case 2:
            return i + this.byte() * 2 ** 32 + this.byte() * 2 ** 40;
        }
        let n = BigInt(i);
        let base = 32n;
        while (len--) {
          n += BigInt(this.byte()) << base;
          base += 8n;
        }
        return n;
      }
      compactLength() {
        let len = this.compact();
        (0, assert_1.default)(typeof len == "number");
        return len;
      }
      str() {
        let len = this.compactLength();
        let buf = this.bytes(len);
        return util_1.UTF8_DECODER.decode(buf);
      }
      bytes(len) {
        let beg = this.idx;
        let end = this.idx += len;
        if (this.buf.length < end) {
          throw eof();
        }
        return this.buf.subarray(beg, end);
      }
      skip(len) {
        this.idx += len;
      }
      bool() {
        return !!this.byte();
      }
      hasBytes() {
        return this.buf.length > this.idx;
      }
      assertEOF() {
        if (this.hasBytes()) {
          throw new Error("Unprocessed data left");
        }
      }
    };
    exports.Src = Src2;
    function eof() {
      return new Error("Unexpected EOF");
    }
  }
});

// ../node_modules/@subsquid/scale-codec/lib/sink.js
var require_sink = __commonJS({
  "../node_modules/@subsquid/scale-codec/lib/sink.js"(exports) {
    "use strict";
    init_shim();
    var __importDefault = exports && exports.__importDefault || function(mod) {
      return mod && mod.__esModule ? mod : { "default": mod };
    };
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.ByteSink = exports.HexSink = exports.Sink = void 0;
    var assert_1 = __importDefault((init_assert_stub(), __toCommonJS(assert_stub_exports)));
    var util_1 = require_util();
    var Sink = class {
      uncheckedU16(val) {
        this.write(val & 255);
        this.write(val >>> 8);
      }
      uncheckedU32(val) {
        this.write(val & 255);
        this.write(val >>> 8 & 255);
        this.write(val >>> 16 & 255);
        this.write(val >>> 24);
      }
      uncheckedU64(val) {
        this.uncheckedU32(Number(val & 0xffffffffn));
        this.uncheckedU32(Number(val >> 32n));
      }
      uncheckedU128(val) {
        this.uncheckedU64(val & 0xffffffffffffffffn);
        this.uncheckedU64(val >> 64n);
      }
      uncheckedU256(val) {
        this.uncheckedU128(val & 2n ** 128n - 1n);
        this.uncheckedU128(val >> 128n);
      }
      u8(val) {
        (0, util_1.checkUnsignedInt)(val, 8);
        this.write(val);
      }
      u16(val) {
        (0, util_1.checkUnsignedInt)(val, 16);
        this.uncheckedU16(val);
      }
      u32(val) {
        (0, util_1.checkUnsignedInt)(val, 32);
        this.uncheckedU32(val);
      }
      u64(val) {
        (0, util_1.checkUnsignedBigInt)(val, 64);
        this.uncheckedU64(val);
      }
      u128(val) {
        (0, util_1.checkUnsignedBigInt)(val, 128);
        this.uncheckedU128(val);
      }
      u256(val) {
        (0, util_1.checkUnsignedBigInt)(val, 256);
        this.uncheckedU256(val);
      }
      i8(val) {
        (0, util_1.checkSignedInt)(val, 8);
        this.write((val + 256) % 256);
      }
      i16(val) {
        (0, util_1.checkSignedInt)(val, 16);
        let base = 2 ** 16;
        val = (val + base) % base;
        this.uncheckedU16(val);
      }
      i32(val) {
        (0, util_1.checkSignedInt)(val, 32);
        let base = 2 ** 32;
        val = (val + base) % base;
        this.uncheckedU32(val);
      }
      i64(val) {
        (0, util_1.checkSignedBigInt)(val, 64);
        let base = 2n ** 64n;
        val = (val + base) % base;
        this.uncheckedU64(val);
      }
      i128(val) {
        (0, util_1.checkSignedBigInt)(val, 128);
        let base = 2n ** 128n;
        val = (val + base) % base;
        this.uncheckedU128(val);
      }
      i256(val) {
        (0, util_1.checkSignedBigInt)(val, 256);
        let base = 2n ** 256n;
        val = (val + base) % base;
        this.uncheckedU256(val);
      }
      str(val) {
        (0, assert_1.default)(typeof val == "string");
        let bytes = util_1.UTF8_ENCODER.encode(val);
        this.compact(bytes.length);
        this.bytes(bytes);
      }
      bool(val) {
        (0, assert_1.default)(typeof val == "boolean");
        this.write(Number(val));
      }
      compact(val) {
        (0, assert_1.default)((typeof val == "number" || typeof val == "bigint") && val >= 0, "invalid compact");
        if (val < 64) {
          this.write(Number(val) * 4);
        } else if (val < 2 ** 14) {
          val = Number(val);
          this.write((val & 63) * 4 + 1);
          this.write(val >>> 6);
        } else if (val < 2 ** 30) {
          val = Number(val);
          this.write((val & 63) * 4 + 2);
          this.write(val >>> 6 & 255);
          this.uncheckedU16(val >>> 14);
        } else if (val < 2n ** 536n) {
          val = BigInt(val);
          this.write((0, util_1.unsignedIntByteLength)(val) * 4 - 13);
          while (val > 0) {
            this.write(Number(val & 0xffn));
            val = val >> 8n;
          }
        } else {
          throw new Error(`${val.toString(16)} is too large for a compact`);
        }
      }
    };
    exports.Sink = Sink;
    var HexSink = class extends Sink {
      constructor() {
        super(...arguments);
        this.out = "0x";
      }
      write(byte) {
        this.out += (byte >>> 4).toString(16);
        this.out += (byte & 15).toString(16);
      }
      bytes(b) {
        if (Buffer.isBuffer(b)) {
          this.out += b.toString("hex");
        } else {
          this.out += Buffer.from(b.buffer, b.byteOffset, b.byteLength).toString("hex");
        }
      }
      toHex() {
        return this.out;
      }
    };
    exports.HexSink = HexSink;
    var ByteSink2 = class extends Sink {
      constructor() {
        super(...arguments);
        this.buf = Buffer.allocUnsafe(128);
        this.pos = 0;
      }
      alloc(size) {
        if (this.buf.length - this.pos < size) {
          let buf = Buffer.allocUnsafe(Math.max(size, this.buf.length) * 2);
          buf.set(this.buf);
          this.buf = buf;
        }
      }
      write(byte) {
        this.alloc(1);
        this.buf[this.pos] = byte;
        this.pos += 1;
      }
      bytes(b) {
        this.alloc(b.length);
        this.buf.set(b, this.pos);
        this.pos += b.length;
      }
      toBytes() {
        return this.buf.subarray(0, this.pos);
      }
    };
    exports.ByteSink = ByteSink2;
  }
});

// ../node_modules/@subsquid/scale-codec/lib/types-codec.js
var require_types_codec = __commonJS({
  "../node_modules/@subsquid/scale-codec/lib/types-codec.js"(exports) {
    "use strict";
    init_shim();
    var __importDefault = exports && exports.__importDefault || function(mod) {
      return mod && mod.__esModule ? mod : { "default": mod };
    };
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.toCodecTypes = exports.getCodecType = void 0;
    var assert_1 = __importDefault((init_assert_stub(), __toCommonJS(assert_stub_exports)));
    var types_1 = require_types();
    var util_1 = require_util();
    function getCodecType(types, ti) {
      let def = types[ti];
      switch (def.kind) {
        case types_1.TypeKind.Compact: {
          let compact = types[def.type];
          (0, assert_1.default)(compact.kind == types_1.TypeKind.Primitive);
          (0, assert_1.default)(compact.primitive[0] == "U");
          return { kind: types_1.TypeKind.Compact, integer: compact.primitive };
        }
        case types_1.TypeKind.Composite:
          if (def.fields.length == 0 || def.fields[0].name == null) {
            return {
              kind: types_1.TypeKind.Tuple,
              tuple: def.fields.map((f) => {
                (0, assert_1.default)(f.name == null);
                return f.type;
              })
            };
          } else {
            return {
              kind: types_1.TypeKind.Struct,
              fields: def.fields.map((f) => {
                let name = (0, util_1.assertNotNull)(f.name);
                return { name, type: f.type };
              })
            };
          }
        case types_1.TypeKind.Variant: {
          let variants = def.variants.filter((v) => v != null);
          let variantsByName = {};
          let uniqueIndexes = new Set(variants.map((v) => v.index));
          if (uniqueIndexes.size != variants.length) {
            throw new Error(`Variant type ${ti} has duplicate case indexes`);
          }
          let len = variants.reduce((len2, v) => Math.max(len2, v.index), 0) + 1;
          let placedVariants = new Array(len);
          variants.forEach((v) => {
            let cv;
            if (v.fields[0]?.name == null) {
              switch (v.fields.length) {
                case 0:
                  cv = { kind: "empty", name: v.name, index: v.index };
                  break;
                case 1:
                  cv = { kind: "value", name: v.name, index: v.index, type: v.fields[0].type };
                  break;
                default:
                  cv = {
                    kind: "tuple",
                    name: v.name,
                    index: v.index,
                    def: {
                      kind: types_1.TypeKind.Tuple,
                      tuple: v.fields.map((f) => {
                        (0, assert_1.default)(f.name == null);
                        return f.type;
                      })
                    }
                  };
              }
            } else {
              cv = {
                kind: "struct",
                name: v.name,
                index: v.index,
                def: {
                  kind: types_1.TypeKind.Struct,
                  fields: v.fields.map((f) => {
                    let name = (0, util_1.assertNotNull)(f.name);
                    return { name, type: f.type };
                  })
                }
              };
            }
            placedVariants[v.index] = cv;
            variantsByName[cv.name] = cv;
          });
          return {
            kind: types_1.TypeKind.Variant,
            variants: placedVariants,
            variantsByName
          };
        }
        default:
          return def;
      }
    }
    exports.getCodecType = getCodecType;
    function toCodecTypes(types) {
      let codecTypes = new Array(types.length);
      for (let i = 0; i < types.length; i++) {
        codecTypes[i] = getCodecType(types, i);
      }
      return codecTypes;
    }
    exports.toCodecTypes = toCodecTypes;
  }
});

// ../node_modules/@subsquid/scale-codec/lib/codec.js
var require_codec = __commonJS({
  "../node_modules/@subsquid/scale-codec/lib/codec.js"(exports) {
    "use strict";
    init_shim();
    var __importDefault = exports && exports.__importDefault || function(mod) {
      return mod && mod.__esModule ? mod : { "default": mod };
    };
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.Codec = void 0;
    var util_internal_hex_1 = require_hex();
    var assert_1 = __importDefault((init_assert_stub(), __toCommonJS(assert_stub_exports)));
    var sink_1 = require_sink();
    var src_1 = require_src();
    var types_1 = require_types();
    var types_codec_1 = require_types_codec();
    var util_1 = require_util();
    var Codec = class {
      constructor(types) {
        this.types = (0, types_codec_1.toCodecTypes)(types);
      }
      decodeBinary(type, data) {
        let src = new src_1.Src(data);
        let val = this.decode(type, src);
        src.assertEOF();
        return val;
      }
      encodeToHex(type, val) {
        let sink = new sink_1.HexSink();
        this.encode(type, val, sink);
        return sink.toHex();
      }
      encodeToBinary(type, val) {
        let sink = new sink_1.ByteSink();
        this.encode(type, val, sink);
        return sink.toBytes();
      }
      decode(type, src) {
        let def = this.types[type];
        switch (def.kind) {
          case types_1.TypeKind.Primitive:
            return decodePrimitive(def.primitive, src);
          case types_1.TypeKind.Compact:
            return decodeCompact(def, src);
          case types_1.TypeKind.BitSequence:
            return decodeBitSequence(src);
          case types_1.TypeKind.Array:
            return this.decodeArray(def, src);
          case types_1.TypeKind.Sequence:
            return this.decodeSequence(def, src);
          case types_1.TypeKind.Tuple:
            return this.decodeTuple(def, src);
          case types_1.TypeKind.Struct:
            return this.decodeStruct(def, src);
          case types_1.TypeKind.Variant:
            return this.decodeVariant(def, src);
          case types_1.TypeKind.Option:
            return this.decodeOption(def, src);
          case types_1.TypeKind.BooleanOption:
            return decodeBooleanOption(src);
          case types_1.TypeKind.Bytes:
            return decodeBytes(src);
          case types_1.TypeKind.BytesArray:
            return src.bytes(def.len);
          case types_1.TypeKind.HexBytes:
            return (0, util_internal_hex_1.toHex)(decodeBytes(src));
          case types_1.TypeKind.HexBytesArray:
            return (0, util_internal_hex_1.toHex)(src.bytes(def.len));
          case types_1.TypeKind.DoNotConstruct:
            (0, util_1.throwUnexpectedCase)("DoNotConstruct type reached");
          default:
            (0, util_1.throwUnexpectedCase)(def.kind);
        }
      }
      decodeArray(def, src) {
        let { len, type } = def;
        let result = new Array(len);
        for (let i = 0; i < len; i++) {
          result[i] = this.decode(type, src);
        }
        return result;
      }
      decodeSequence(def, src) {
        let len = src.compactLength();
        let result = new Array(len);
        for (let i = 0; i < len; i++) {
          result[i] = this.decode(def.type, src);
        }
        return result;
      }
      decodeTuple(def, src) {
        if (def.tuple.length == 0)
          return null;
        let result = new Array(def.tuple.length);
        for (let i = 0; i < def.tuple.length; i++) {
          result[i] = this.decode(def.tuple[i], src);
        }
        return result;
      }
      decodeStruct(def, src) {
        let result = {};
        for (let i = 0; i < def.fields.length; i++) {
          let f = def.fields[i];
          result[f.name] = this.decode(f.type, src);
        }
        return result;
      }
      decodeVariant(def, src) {
        let idx = src.u8();
        let variant = def.variants[idx];
        if (variant == null)
          (0, util_1.throwUnexpectedCase)(`unknown variant index: ${idx}`);
        switch (variant.kind) {
          case "empty":
            return {
              __kind: variant.name
            };
          case "tuple":
            return {
              __kind: variant.name,
              value: this.decodeTuple(variant.def, src)
            };
          case "value":
            return {
              __kind: variant.name,
              value: this.decode(variant.type, src)
            };
          case "struct": {
            let value = this.decodeStruct(variant.def, src);
            value.__kind = variant.name;
            return value;
          }
          default:
            (0, util_1.throwUnexpectedCase)();
        }
      }
      decodeOption(def, src) {
        let byte = src.u8();
        switch (byte) {
          case 0:
            return void 0;
          case 1:
            return this.decode(def.type, src);
          default:
            (0, util_1.throwUnexpectedCase)(byte.toString());
        }
      }
      encode(type, val, sink) {
        let def = this.types[type];
        switch (def.kind) {
          case types_1.TypeKind.Primitive:
            encodePrimitive(def.primitive, val, sink);
            break;
          case types_1.TypeKind.Compact:
            sink.compact(val);
            break;
          case types_1.TypeKind.BitSequence:
            encodeBitSequence(val, sink);
            break;
          case types_1.TypeKind.Array:
            this.encodeArray(def, val, sink);
            break;
          case types_1.TypeKind.Sequence:
            this.encodeSequence(def, val, sink);
            break;
          case types_1.TypeKind.Tuple:
            this.encodeTuple(def, val, sink);
            break;
          case types_1.TypeKind.Struct:
            this.encodeStruct(def, val, sink);
            break;
          case types_1.TypeKind.Variant:
            this.encodeVariant(def, val, sink);
            break;
          case types_1.TypeKind.BytesArray:
            encodeBytesArray(def, val, sink);
            break;
          case types_1.TypeKind.HexBytesArray:
            encodeBytesArray(def, (0, util_internal_hex_1.decodeHex)(val), sink);
            break;
          case types_1.TypeKind.Bytes:
            encodeBytes(val, sink);
            break;
          case types_1.TypeKind.HexBytes:
            encodeBytes((0, util_internal_hex_1.decodeHex)(val), sink);
            break;
          case types_1.TypeKind.BooleanOption:
            encodeBooleanOption(val, sink);
            break;
          case types_1.TypeKind.Option:
            this.encodeOption(def, val, sink);
            break;
          default:
            (0, util_1.throwUnexpectedCase)(def.kind);
        }
      }
      encodeArray(def, val, sink) {
        (0, assert_1.default)(Array.isArray(val) && val.length == def.len);
        for (let i = 0; i < val.length; i++) {
          this.encode(def.type, val[i], sink);
        }
      }
      encodeSequence(def, val, sink) {
        (0, assert_1.default)(Array.isArray(val));
        sink.compact(val.length);
        for (let i = 0; i < val.length; i++) {
          this.encode(def.type, val[i], sink);
        }
      }
      encodeTuple(def, val, sink) {
        if (def.tuple.length == 0) {
          (0, assert_1.default)(val == null);
          return;
        }
        (0, assert_1.default)(Array.isArray(val) && def.tuple.length == val.length);
        for (let i = 0; i < val.length; i++) {
          this.encode(def.tuple[i], val[i], sink);
        }
      }
      encodeStruct(def, val, sink) {
        for (let i = 0; i < def.fields.length; i++) {
          let f = def.fields[i];
          this.encode(f.type, val[f.name], sink);
        }
      }
      encodeVariant(def, val, sink) {
        (0, assert_1.default)(typeof val?.__kind == "string", "not a variant type value");
        let variant = def.variantsByName[val.__kind];
        if (variant == null)
          throw new Error(`Unknown variant: ${val.__kind}`);
        sink.u8(variant.index);
        switch (variant.kind) {
          case "empty":
            break;
          case "value":
            this.encode(variant.type, val.value, sink);
            break;
          case "tuple":
            this.encodeTuple(variant.def, val.value, sink);
            break;
          case "struct":
            this.encodeStruct(variant.def, val, sink);
            break;
          default:
            (0, util_1.throwUnexpectedCase)();
        }
      }
      encodeOption(def, val, sink) {
        if (val === void 0) {
          sink.u8(0);
        } else {
          sink.u8(1);
          this.encode(def.type, val, sink);
        }
      }
    };
    exports.Codec = Codec;
    function decodeBytes(src) {
      let len = src.compactLength();
      return src.bytes(len);
    }
    function encodeBytes(val, sink) {
      (0, assert_1.default)(val instanceof Uint8Array);
      sink.compact(val.length);
      sink.bytes(val);
    }
    function encodeBytesArray(def, val, sink) {
      (0, assert_1.default)(val instanceof Uint8Array && val.length == def.len);
      sink.bytes(val);
    }
    function decodeBitSequence(src) {
      let bitLength = src.compactLength();
      let byteLength = Math.ceil(bitLength / 8);
      let bytes = src.bytes(byteLength);
      return {
        bytes,
        bitLength
      };
    }
    function encodeBitSequence(val, sink) {
      (0, assert_1.default)(val && typeof val == "object" && Number.isInteger(val.bitLength) && val.bytes instanceof Uint8Array);
      let bits = val;
      (0, assert_1.default)(Math.ceil(bits.bitLength / 8) == bits.bytes.length);
      sink.compact(bits.bitLength);
      sink.bytes(bits.bytes);
    }
    function decodeBooleanOption(src) {
      let byte = src.u8();
      switch (byte) {
        case 0:
          return null;
        case 1:
          return true;
        case 2:
          return false;
        default:
          (0, util_1.throwUnexpectedCase)(byte.toString());
      }
    }
    function encodeBooleanOption(val, sink) {
      if (val == null) {
        sink.u8(0);
      } else {
        (0, assert_1.default)(typeof val == "boolean");
        sink.u8(val ? 1 : 2);
      }
    }
    function decodeCompact(type, src) {
      let n = src.compact();
      switch (type.integer) {
        case "U8":
        case "U16":
        case "U32":
          return n;
        default:
          return BigInt(n);
      }
    }
    function decodePrimitive(type, src) {
      switch (type) {
        case "I8":
          return src.i8();
        case "U8":
          return src.u8();
        case "I16":
          return src.i16();
        case "U16":
          return src.u16();
        case "I32":
          return src.i32();
        case "U32":
          return src.u32();
        case "I64":
          return src.i64();
        case "U64":
          return src.u64();
        case "I128":
          return src.i128();
        case "U128":
          return src.u128();
        case "I256":
          return src.i256();
        case "U256":
          return src.u256();
        case "Bool":
          return src.bool();
        case "Str":
          return src.str();
        default:
          (0, util_1.throwUnexpectedCase)(type);
      }
    }
    function encodePrimitive(type, val, sink) {
      switch (type) {
        case "I8":
          sink.i8(val);
          break;
        case "U8":
          sink.u8(val);
          break;
        case "I16":
          sink.i16(val);
          break;
        case "U16":
          sink.u16(val);
          break;
        case "I32":
          sink.i32(val);
          break;
        case "U32":
          sink.u32(val);
          break;
        case "I64":
          sink.i64(val);
          break;
        case "U64":
          sink.u64(val);
          break;
        case "I128":
          sink.i128(val);
          break;
        case "U128":
          sink.u128(val);
          break;
        case "I256":
          sink.i256(val);
          break;
        case "U256":
          sink.u256(val);
          break;
        case "Bool":
          sink.bool(val);
          break;
        case "Str":
          sink.str(val);
          break;
        default:
          (0, util_1.throwUnexpectedCase)(type);
      }
    }
  }
});

// ../node_modules/@subsquid/util-internal-json/lib/json.js
var require_json = __commonJS({
  "../node_modules/@subsquid/util-internal-json/lib/json.js"(exports) {
    "use strict";
    init_shim();
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.toJSON = toJSON;
    var util_internal_hex_1 = require_hex();
    var isRawJSON = JSON.isRawJSON ?? (() => false);
    function toJSON(val) {
      let json;
      switch (typeof val) {
        case "bigint":
          return val.toString();
        case "object":
          if (val == null)
            return null;
          if (isRawJSON(val)) {
            return val;
          } else if (val instanceof Uint8Array) {
            return (0, util_internal_hex_1.toHex)(val);
          } else if (val instanceof Date) {
            return val.toISOString();
          } else if (typeof val.toJSON == "function" && (json = val.toJSON()) !== val) {
            return toJSON(json);
          } else if (val instanceof Error) {
            json = {};
            if (val.stack) {
              json.stack = val.stack;
            } else {
              json.stack = val.toString();
            }
            if (val.cause != null) {
              json.cause = toJSON(val.cause);
            }
            json = toJsonObject(val, json);
            return json;
          } else if (val instanceof Map) {
            let entries = [];
            for (let [k, v] of val.entries()) {
              entries.push({ k, v });
            }
            return toJSON({ map: entries });
          } else if (val instanceof Set) {
            return toJSON({ set: [...val] });
          } else if (Array.isArray(val)) {
            return toJsonArray(val);
          } else {
            return toJsonObject(val);
          }
        default:
          return val;
      }
    }
    function toJsonArray(val) {
      let arr = new Array(val.length);
      for (let i = 0; i < val.length; i++) {
        arr[i] = toJSON(val[i]);
      }
      return arr;
    }
    function toJsonObject(val, result) {
      result = result || {};
      for (let key in val) {
        result[key] = toJSON(val[key]);
      }
      return result;
    }
  }
});

// ../node_modules/@subsquid/scale-codec/lib/codec-json.js
var require_codec_json = __commonJS({
  "../node_modules/@subsquid/scale-codec/lib/codec-json.js"(exports) {
    "use strict";
    init_shim();
    var __importDefault = exports && exports.__importDefault || function(mod) {
      return mod && mod.__esModule ? mod : { "default": mod };
    };
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.decodeBinaryArray = exports.JsonCodec = void 0;
    var util_internal_hex_1 = require_hex();
    var util_internal_json_1 = require_json();
    var assert_1 = __importDefault((init_assert_stub(), __toCommonJS(assert_stub_exports)));
    var types_1 = require_types();
    var types_codec_1 = require_types_codec();
    var util_1 = require_util();
    var JsonCodec = class {
      static encode(val) {
        return (0, util_internal_json_1.toJSON)(val);
      }
      constructor(types) {
        this.types = (0, types_codec_1.toCodecTypes)(types);
      }
      decode(type, val) {
        let def = this.types[type];
        switch (def.kind) {
          case types_1.TypeKind.Primitive:
            return decodePrimitive(def.primitive, val);
          case types_1.TypeKind.Compact:
            return decodePrimitive(def.integer, val);
          case types_1.TypeKind.BitSequence:
            return (0, util_internal_hex_1.decodeHex)(val);
          case types_1.TypeKind.Array:
            return this.decodeArray(def, val);
          case types_1.TypeKind.Sequence:
            return this.decodeSequence(def, val);
          case types_1.TypeKind.Tuple:
            return this.decodeTuple(def, val);
          case types_1.TypeKind.Struct:
            return this.decodeStruct(def, val);
          case types_1.TypeKind.Variant:
            return this.decodeVariant(def, val);
          case types_1.TypeKind.Option:
            return this.decodeOption(def, val);
          case types_1.TypeKind.BooleanOption:
            return decodeBooleanOption(val);
          case types_1.TypeKind.Bytes:
            return (0, util_internal_hex_1.decodeHex)(val);
          case types_1.TypeKind.BytesArray:
            return decodeBinaryArray(def.len, val);
          case types_1.TypeKind.HexBytes:
          case types_1.TypeKind.HexBytesArray:
            (0, assert_1.default)((0, util_internal_hex_1.isHex)(val));
            return val;
          case types_1.TypeKind.DoNotConstruct:
            (0, util_1.throwUnexpectedCase)("DoNotConstruct type reached");
          default:
            (0, util_1.throwUnexpectedCase)();
        }
      }
      decodeArray(def, val) {
        let { len, type } = def;
        (0, assert_1.default)(Array.isArray(val));
        (0, assert_1.default)(val.length == len);
        let result = new Array(len);
        for (let i = 0; i < len; i++) {
          result[i] = this.decode(type, val[i]);
        }
        return result;
      }
      decodeSequence(def, val) {
        (0, assert_1.default)(Array.isArray(val));
        let result = new Array(val.length);
        for (let i = 0; i < val.length; i++) {
          result[i] = this.decode(def.type, val[i]);
        }
        return result;
      }
      decodeTuple(def, value) {
        let items = def.tuple;
        if (items.length == 0) {
          (0, assert_1.default)(value == null || Array.isArray(value) && value.length == 0);
          return null;
        } else {
          (0, assert_1.default)(Array.isArray(value));
          (0, assert_1.default)(value.length == items.length);
          let result = new Array(items.length);
          for (let i = 0; i < items.length; i++) {
            result[i] = this.decode(items[i], value[i]);
          }
          return result;
        }
      }
      decodeStruct(def, value) {
        (0, assert_1.default)((0, util_1.isObject)(value));
        let result = {};
        for (let i = 0; i < def.fields.length; i++) {
          let f = def.fields[i];
          result[f.name] = this.decode(f.type, value[f.name]);
        }
        return result;
      }
      decodeVariant(def, val) {
        (0, assert_1.default)((0, util_1.isObject)(val));
        (0, assert_1.default)(typeof val.__kind == "string");
        let variant = def.variantsByName[val.__kind];
        if (variant == null)
          throw new Error(`Unknown variant ${val.__kind}`);
        switch (variant.kind) {
          case "empty":
            return {
              __kind: val.__kind
            };
          case "value":
            return {
              __kind: val.__kind,
              value: this.decode(variant.type, val.value)
            };
          case "tuple":
            return {
              __kind: val.__kind,
              value: this.decodeTuple(variant.def, val.value)
            };
          case "struct": {
            let s = this.decodeStruct(variant.def, val);
            s.__kind = val.__kind;
            return s;
          }
          default:
            (0, util_1.throwUnexpectedCase)(variant.kind);
        }
      }
      decodeOption(def, value) {
        return value == null ? void 0 : this.decode(def.type, value);
      }
    };
    exports.JsonCodec = JsonCodec;
    function decodePrimitive(type, value) {
      switch (type) {
        case "I8":
          (0, util_1.checkSignedInt)(value, 8);
          return value;
        case "I16":
          (0, util_1.checkSignedInt)(value, 16);
          return value;
        case "I32":
          (0, util_1.checkSignedInt)(value, 32);
          return value;
        case "I64":
          return (0, util_1.toSignedBigInt)(value, 64);
        case "I128":
          return (0, util_1.toSignedBigInt)(value, 128);
        case "I256":
          return (0, util_1.toSignedBigInt)(value, 256);
        case "U8":
          (0, util_1.checkUnsignedInt)(value, 8);
          return value;
        case "U16":
          (0, util_1.checkUnsignedInt)(value, 16);
          return value;
        case "U32":
          (0, util_1.checkUnsignedInt)(value, 32);
          return value;
        case "U64":
          return (0, util_1.toUnsignedBigInt)(value, 64);
        case "U128":
          return (0, util_1.toUnsignedBigInt)(value, 128);
        case "U256":
          return (0, util_1.toUnsignedBigInt)(value, 256);
        case "Bool":
          (0, assert_1.default)(typeof value == "boolean");
          return value;
        case "Str":
          (0, assert_1.default)(typeof value == "string");
          return value;
        default:
          (0, util_1.throwUnexpectedCase)(type);
      }
    }
    function decodeBooleanOption(value) {
      if (value == null)
        return void 0;
      (0, assert_1.default)(typeof value == "boolean");
      return value;
    }
    function decodeBinaryArray(len, value) {
      let buf = (0, util_internal_hex_1.decodeHex)(value);
      (0, assert_1.default)(buf.length == len);
      return buf;
    }
    exports.decodeBinaryArray = decodeBinaryArray;
  }
});

// ../node_modules/@subsquid/scale-codec/lib/index.js
var require_lib = __commonJS({
  "../node_modules/@subsquid/scale-codec/lib/index.js"(exports) {
    "use strict";
    init_shim();
    var __createBinding = exports && exports.__createBinding || (Object.create ? (function(o, m, k, k2) {
      if (k2 === void 0) k2 = k;
      var desc = Object.getOwnPropertyDescriptor(m, k);
      if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
        desc = { enumerable: true, get: function() {
          return m[k];
        } };
      }
      Object.defineProperty(o, k2, desc);
    }) : (function(o, m, k, k2) {
      if (k2 === void 0) k2 = k;
      o[k2] = m[k];
    }));
    var __exportStar = exports && exports.__exportStar || function(m, exports2) {
      for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports2, p)) __createBinding(exports2, m, p);
    };
    Object.defineProperty(exports, "__esModule", { value: true });
    __exportStar(require_types(), exports);
    __exportStar(require_src(), exports);
    __exportStar(require_sink(), exports);
    __exportStar(require_codec(), exports);
    __exportStar(require_codec_json(), exports);
  }
});

// ../node_modules/@midnightntwrk/wallet-sdk-address-format/dist/index.js
var subsquidScale, mainnet, NetworkId, BLSScalar, ScaleBigInt, Bech32mSymbol, MidnightBech32m, Bech32mCodec, ShieldedAddress, ShieldedEncryptionSecretKey, ShieldedCoinPublicKey, ShieldedEncryptionPublicKey, UnshieldedAddress, DustAddress;
var init_dist2 = __esm({
  "../node_modules/@midnightntwrk/wallet-sdk-address-format/dist/index.js"() {
    init_shim();
    init_midnight_ledger_wasm_v9();
    init_base();
    subsquidScale = __toESM(require_lib(), 1);
    mainnet = /* @__PURE__ */ Symbol("Mainnet");
    NetworkId = {
      toString: (networkId) => {
        return networkId === mainnet ? "mainnet" : networkId;
      }
    };
    BLSScalar = {
      bytes: 32,
      modulus: BigInt("0x73eda753299d7d483339d80809a1d80553bda402fffe5bfeffffffff00000001")
    };
    ScaleBigInt = {
      encode: (data) => {
        const sink = new subsquidScale.ByteSink();
        sink.compact(data);
        return Buffer.from(sink.toBytes());
      },
      decode: (repr) => {
        const src = new subsquidScale.Src(repr);
        const res = src.compact();
        src.assertEOF();
        return BigInt(res);
      }
    };
    Bech32mSymbol = /* @__PURE__ */ Symbol("MidnightBech32m");
    MidnightBech32m = class _MidnightBech32m {
      static prefix = "mn";
      static encode(networkId, item) {
        return item[Bech32mSymbol].encode(networkId, item);
      }
      static validateSegment(segmentName, segment) {
        const result = /^[A-Za-z1-9-]+$/.test(segment);
        if (!result) {
          throw new Error(`Segment ${segmentName}: ${segment} contains disallowed characters. Allowed characters are only numbers, latin letters and a hyphen`);
        }
      }
      /**
       * Parses any `mn_`-prefixed Bech32m string, whatever its length, into its credential type, network and payload.
       *
       * Midnight addresses exceed BIP-173's 90-character limit by design (a shielded address is 124 characters on mainnet,
       * and the network identifier is unbounded), so no overall length is enforced here: each credential type's codec
       * checks its own payload size when the result is decoded.
       *
       * @example
       *   const parsed = MidnightBech32m.parse(encoded);
       *   // Equivalent to ShieldedAddress.codec.decode('testnet', parsed)
       *   const address = parsed.decode(ShieldedAddress, 'testnet');
       *
       * @param bech32string - The Bech32m string to parse, such as `mn_shield-addr_testnet1…`.
       * @returns The credential type, network (`mainnet` when the string has no network segment) and raw payload.
       * @throws Error if the checksum or characters are invalid, the prefix is not `mn`, or the type or network segment
       *   contains a disallowed character.
       */
      static parse(bech32string) {
        const bech32parsed = bech32m.decodeToBytes(bech32string, false);
        const [prefix, type, network = mainnet] = bech32parsed.prefix.split("_");
        if (prefix != _MidnightBech32m.prefix) {
          throw new Error(`Expected prefix ${_MidnightBech32m.prefix}`);
        }
        _MidnightBech32m.validateSegment("type", type);
        if (network != mainnet) {
          _MidnightBech32m.validateSegment("network", network);
        }
        return new _MidnightBech32m(type, network, Buffer.from(bech32parsed.bytes));
      }
      type;
      network;
      data;
      constructor(type, network, data) {
        this.data = data;
        this.network = network;
        this.type = type;
        _MidnightBech32m.validateSegment("type", type);
        if (network != mainnet) {
          _MidnightBech32m.validateSegment("network", network);
        }
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      decode(tclass, networkId) {
        return tclass[Bech32mSymbol].decode(networkId, this);
      }
      asString() {
        const networkSegment = this.network == mainnet ? "" : `_${this.network}`;
        return bech32m.encode(`${_MidnightBech32m.prefix}_${this.type}${networkSegment}`, bech32m.toWords(this.data), false);
      }
      toString() {
        return this.asString();
      }
    };
    Bech32mCodec = class _Bech32mCodec {
      type;
      dataToBytes;
      dataFromBytes;
      constructor(type, dataToBytes, dataFromBytes) {
        this.dataFromBytes = dataFromBytes;
        this.dataToBytes = dataToBytes;
        this.type = type;
      }
      encode(networkId, data) {
        const context = _Bech32mCodec.createContext(networkId);
        return new MidnightBech32m(this.type, context.networkId, this.dataToBytes(data));
      }
      decode(networkId, repr) {
        const context = _Bech32mCodec.createContext(networkId);
        if (repr.type != this.type) {
          throw new Error(`Expected type ${this.type}, got ${repr.type}`);
        }
        if (context.networkId != repr.network) {
          throw new Error(`Expected ${NetworkId.toString(context.networkId)} address, got ${NetworkId.toString(repr.network)} one`);
        }
        return this.dataFromBytes(repr.data);
      }
      static createContext(networkId) {
        if (networkId === "mainnet") {
          return { networkId: mainnet };
        } else {
          return { networkId };
        }
      }
    };
    ShieldedAddress = class _ShieldedAddress {
      static codec = new Bech32mCodec("shield-addr", (addr) => Buffer.concat([addr.coinPublicKey.data, addr.encryptionPublicKey.data]), (bytes) => {
        if (bytes.length != ShieldedCoinPublicKey.keyLength + ShieldedEncryptionPublicKey.keyLength) {
          throw new Error("Shielded address needs to be 64 bytes long");
        }
        const coinPublicKey = new ShieldedCoinPublicKey(bytes.subarray(0, ShieldedCoinPublicKey.keyLength));
        const encryptionPublicKey = new ShieldedEncryptionPublicKey(bytes.subarray(ShieldedCoinPublicKey.keyLength));
        return new _ShieldedAddress(coinPublicKey, encryptionPublicKey);
      });
      static [Bech32mSymbol] = _ShieldedAddress.codec;
      [Bech32mSymbol] = _ShieldedAddress.codec;
      coinPublicKey;
      encryptionPublicKey;
      constructor(coinPublicKey, encryptionPublicKey) {
        this.encryptionPublicKey = encryptionPublicKey;
        this.coinPublicKey = coinPublicKey;
      }
      coinPublicKeyString() {
        return this.coinPublicKey.data.toString("hex");
      }
      encryptionPublicKeyString() {
        return this.encryptionPublicKey.data.toString("hex");
      }
      equals(other) {
        return this.coinPublicKey.equals(other.coinPublicKey) && this.encryptionPublicKey.equals(other.encryptionPublicKey);
      }
    };
    ShieldedEncryptionSecretKey = class _ShieldedEncryptionSecretKey {
      static codec = new Bech32mCodec("shield-esk", (esk) => Buffer.from(esk.zswap.yesIKnowTheSecurityImplicationsOfThis_serialize()), (repr) => new _ShieldedEncryptionSecretKey(EncryptionSecretKey.deserialize(repr)));
      // There are some bits in serialization of field elements and elliptic curve points, that are hard to replicate
      // Thus using zswap implementation directly for serialization purposes
      zswap;
      constructor(zswap) {
        this.zswap = zswap;
      }
    };
    ShieldedCoinPublicKey = class _ShieldedCoinPublicKey {
      static keyLength = 32;
      static codec = new Bech32mCodec("shield-cpk", (cpk) => cpk.data, (repr) => new _ShieldedCoinPublicKey(repr));
      static fromHexString(hexString) {
        return new _ShieldedCoinPublicKey(Buffer.from(hexString, "hex"));
      }
      data;
      constructor(data) {
        this.data = data;
        if (data.length != _ShieldedCoinPublicKey.keyLength) {
          throw new Error("Coin public key needs to be 32 bytes long");
        }
      }
      toHexString() {
        return this.data.toString("hex");
      }
      equals(other) {
        const otherKey = typeof other === "string" ? _ShieldedCoinPublicKey.fromHexString(other) : other;
        return otherKey.data.equals(this.data);
      }
    };
    ShieldedEncryptionPublicKey = class _ShieldedEncryptionPublicKey {
      static keyLength = 32;
      static codec = new Bech32mCodec("shield-epk", (cpk) => cpk.data, (repr) => new _ShieldedEncryptionPublicKey(repr));
      static fromHexString(hexString) {
        return new _ShieldedEncryptionPublicKey(Buffer.from(hexString, "hex"));
      }
      data;
      constructor(data) {
        this.data = data;
        if (data.length != _ShieldedEncryptionPublicKey.keyLength) {
          throw new Error("Encryption public key needs to be 32 bytes long");
        }
      }
      toHexString() {
        return this.data.toString("hex");
      }
      equals(other) {
        const otherKey = typeof other === "string" ? _ShieldedEncryptionPublicKey.fromHexString(other) : other;
        return otherKey.data.equals(this.data);
      }
    };
    UnshieldedAddress = class _UnshieldedAddress {
      data;
      static keyLength = 32;
      static codec = new Bech32mCodec("addr", (addr) => addr.data, (repr) => new _UnshieldedAddress(repr));
      static [Bech32mSymbol] = _UnshieldedAddress.codec;
      [Bech32mSymbol] = _UnshieldedAddress.codec;
      constructor(data) {
        if (data.length != _UnshieldedAddress.keyLength) {
          throw new Error("Unshielded address needs to be 32 bytes long");
        }
        this.data = data;
      }
      get hexString() {
        return this.data.toString("hex");
      }
      equals(other) {
        const otherAddress = typeof other === "string" ? new _UnshieldedAddress(Buffer.from(other, "hex")) : other;
        return otherAddress.data.equals(this.data);
      }
    };
    DustAddress = class _DustAddress {
      data;
      static codec = new Bech32mCodec("dust", (daddr) => daddr.serialize(), (repr) => new _DustAddress(ScaleBigInt.decode(repr)));
      static [Bech32mSymbol] = _DustAddress.codec;
      [Bech32mSymbol] = _DustAddress.codec;
      static encodePublicKey = (networkId, publicKey) => {
        return _DustAddress.codec.encode(networkId, new _DustAddress(publicKey)).asString();
      };
      constructor(data) {
        if (data >= BLSScalar.modulus) {
          throw new Error("Dust address is too large");
        }
        this.data = data;
      }
      serialize() {
        return ScaleBigInt.encode(this.data);
      }
      get hexString() {
        return this.serialize().toString("hex");
      }
      equals(other) {
        const otherAddress = typeof other === "bigint" ? other : other.data;
        return otherAddress === this.data;
      }
    };
  }
});

// ../node_modules/base64-js/index.js
var require_base64_js2 = __commonJS({
  "../node_modules/base64-js/index.js"(exports) {
    "use strict";
    init_shim();
    exports.byteLength = byteLength;
    exports.toByteArray = toByteArray;
    exports.fromByteArray = fromByteArray;
    var lookup = [];
    var revLookup = [];
    var Arr = typeof Uint8Array !== "undefined" ? Uint8Array : Array;
    var code = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    for (i = 0, len = code.length; i < len; ++i) {
      lookup[i] = code[i];
      revLookup[code.charCodeAt(i)] = i;
    }
    var i;
    var len;
    revLookup["-".charCodeAt(0)] = 62;
    revLookup["_".charCodeAt(0)] = 63;
    function getLens(b64) {
      var len2 = b64.length;
      if (len2 % 4 > 0) {
        throw new Error("Invalid string. Length must be a multiple of 4");
      }
      var validLen = b64.indexOf("=");
      if (validLen === -1) validLen = len2;
      var placeHoldersLen = validLen === len2 ? 0 : 4 - validLen % 4;
      return [validLen, placeHoldersLen];
    }
    function byteLength(b64) {
      var lens = getLens(b64);
      var validLen = lens[0];
      var placeHoldersLen = lens[1];
      return (validLen + placeHoldersLen) * 3 / 4 - placeHoldersLen;
    }
    function _byteLength(b64, validLen, placeHoldersLen) {
      return (validLen + placeHoldersLen) * 3 / 4 - placeHoldersLen;
    }
    function toByteArray(b64) {
      var tmp;
      var lens = getLens(b64);
      var validLen = lens[0];
      var placeHoldersLen = lens[1];
      var arr = new Arr(_byteLength(b64, validLen, placeHoldersLen));
      var curByte = 0;
      var len2 = placeHoldersLen > 0 ? validLen - 4 : validLen;
      var i2;
      for (i2 = 0; i2 < len2; i2 += 4) {
        tmp = revLookup[b64.charCodeAt(i2)] << 18 | revLookup[b64.charCodeAt(i2 + 1)] << 12 | revLookup[b64.charCodeAt(i2 + 2)] << 6 | revLookup[b64.charCodeAt(i2 + 3)];
        arr[curByte++] = tmp >> 16 & 255;
        arr[curByte++] = tmp >> 8 & 255;
        arr[curByte++] = tmp & 255;
      }
      if (placeHoldersLen === 2) {
        tmp = revLookup[b64.charCodeAt(i2)] << 2 | revLookup[b64.charCodeAt(i2 + 1)] >> 4;
        arr[curByte++] = tmp & 255;
      }
      if (placeHoldersLen === 1) {
        tmp = revLookup[b64.charCodeAt(i2)] << 10 | revLookup[b64.charCodeAt(i2 + 1)] << 4 | revLookup[b64.charCodeAt(i2 + 2)] >> 2;
        arr[curByte++] = tmp >> 8 & 255;
        arr[curByte++] = tmp & 255;
      }
      return arr;
    }
    function tripletToBase64(num) {
      return lookup[num >> 18 & 63] + lookup[num >> 12 & 63] + lookup[num >> 6 & 63] + lookup[num & 63];
    }
    function encodeChunk(uint8, start, end) {
      var tmp;
      var output = [];
      for (var i2 = start; i2 < end; i2 += 3) {
        tmp = (uint8[i2] << 16 & 16711680) + (uint8[i2 + 1] << 8 & 65280) + (uint8[i2 + 2] & 255);
        output.push(tripletToBase64(tmp));
      }
      return output.join("");
    }
    function fromByteArray(uint8) {
      var tmp;
      var len2 = uint8.length;
      var extraBytes = len2 % 3;
      var parts = [];
      var maxChunkLength = 16383;
      for (var i2 = 0, len22 = len2 - extraBytes; i2 < len22; i2 += maxChunkLength) {
        parts.push(encodeChunk(uint8, i2, i2 + maxChunkLength > len22 ? len22 : i2 + maxChunkLength));
      }
      if (extraBytes === 1) {
        tmp = uint8[len2 - 1];
        parts.push(
          lookup[tmp >> 2] + lookup[tmp << 4 & 63] + "=="
        );
      } else if (extraBytes === 2) {
        tmp = (uint8[len2 - 2] << 8) + uint8[len2 - 1];
        parts.push(
          lookup[tmp >> 10] + lookup[tmp >> 4 & 63] + lookup[tmp << 2 & 63] + "="
        );
      }
      return parts.join("");
    }
  }
});

// ../node_modules/ieee754/index.js
var require_ieee7542 = __commonJS({
  "../node_modules/ieee754/index.js"(exports) {
    init_shim();
    exports.read = function(buffer, offset, isLE2, mLen, nBytes) {
      var e, m;
      var eLen = nBytes * 8 - mLen - 1;
      var eMax = (1 << eLen) - 1;
      var eBias = eMax >> 1;
      var nBits = -7;
      var i = isLE2 ? nBytes - 1 : 0;
      var d = isLE2 ? -1 : 1;
      var s = buffer[offset + i];
      i += d;
      e = s & (1 << -nBits) - 1;
      s >>= -nBits;
      nBits += eLen;
      for (; nBits > 0; e = e * 256 + buffer[offset + i], i += d, nBits -= 8) {
      }
      m = e & (1 << -nBits) - 1;
      e >>= -nBits;
      nBits += mLen;
      for (; nBits > 0; m = m * 256 + buffer[offset + i], i += d, nBits -= 8) {
      }
      if (e === 0) {
        e = 1 - eBias;
      } else if (e === eMax) {
        return m ? NaN : (s ? -1 : 1) * Infinity;
      } else {
        m = m + Math.pow(2, mLen);
        e = e - eBias;
      }
      return (s ? -1 : 1) * m * Math.pow(2, e - mLen);
    };
    exports.write = function(buffer, value, offset, isLE2, mLen, nBytes) {
      var e, m, c;
      var eLen = nBytes * 8 - mLen - 1;
      var eMax = (1 << eLen) - 1;
      var eBias = eMax >> 1;
      var rt = mLen === 23 ? Math.pow(2, -24) - Math.pow(2, -77) : 0;
      var i = isLE2 ? 0 : nBytes - 1;
      var d = isLE2 ? 1 : -1;
      var s = value < 0 || value === 0 && 1 / value < 0 ? 1 : 0;
      value = Math.abs(value);
      if (isNaN(value) || value === Infinity) {
        m = isNaN(value) ? 1 : 0;
        e = eMax;
      } else {
        e = Math.floor(Math.log(value) / Math.LN2);
        if (value * (c = Math.pow(2, -e)) < 1) {
          e--;
          c *= 2;
        }
        if (e + eBias >= 1) {
          value += rt / c;
        } else {
          value += rt * Math.pow(2, 1 - eBias);
        }
        if (value * c >= 2) {
          e++;
          c /= 2;
        }
        if (e + eBias >= eMax) {
          m = 0;
          e = eMax;
        } else if (e + eBias >= 1) {
          m = (value * c - 1) * Math.pow(2, mLen);
          e = e + eBias;
        } else {
          m = value * Math.pow(2, eBias - 1) * Math.pow(2, mLen);
          e = 0;
        }
      }
      for (; mLen >= 8; buffer[offset + i] = m & 255, i += d, m /= 256, mLen -= 8) {
      }
      e = e << mLen | m;
      eLen += mLen;
      for (; eLen > 0; buffer[offset + i] = e & 255, i += d, e /= 256, eLen -= 8) {
      }
      buffer[offset + i - d] |= s * 128;
    };
  }
});

// ../node_modules/buffer/index.js
var require_buffer2 = __commonJS({
  "../node_modules/buffer/index.js"(exports) {
    "use strict";
    init_shim();
    var base64 = require_base64_js2();
    var ieee754 = require_ieee7542();
    var customInspectSymbol = typeof Symbol === "function" && typeof Symbol["for"] === "function" ? Symbol["for"]("nodejs.util.inspect.custom") : null;
    exports.Buffer = Buffer5;
    exports.SlowBuffer = SlowBuffer;
    exports.INSPECT_MAX_BYTES = 50;
    var K_MAX_LENGTH = 2147483647;
    exports.kMaxLength = K_MAX_LENGTH;
    Buffer5.TYPED_ARRAY_SUPPORT = typedArraySupport();
    if (!Buffer5.TYPED_ARRAY_SUPPORT && typeof console !== "undefined" && typeof console.error === "function") {
      console.error(
        "This browser lacks typed array (Uint8Array) support which is required by `buffer` v5.x. Use `buffer` v4.x if you require old browser support."
      );
    }
    function typedArraySupport() {
      try {
        const arr = new Uint8Array(1);
        const proto = { foo: function() {
          return 42;
        } };
        Object.setPrototypeOf(proto, Uint8Array.prototype);
        Object.setPrototypeOf(arr, proto);
        return arr.foo() === 42;
      } catch (e) {
        return false;
      }
    }
    Object.defineProperty(Buffer5.prototype, "parent", {
      enumerable: true,
      get: function() {
        if (!Buffer5.isBuffer(this)) return void 0;
        return this.buffer;
      }
    });
    Object.defineProperty(Buffer5.prototype, "offset", {
      enumerable: true,
      get: function() {
        if (!Buffer5.isBuffer(this)) return void 0;
        return this.byteOffset;
      }
    });
    function createBuffer(length) {
      if (length > K_MAX_LENGTH) {
        throw new RangeError('The value "' + length + '" is invalid for option "size"');
      }
      const buf = new Uint8Array(length);
      Object.setPrototypeOf(buf, Buffer5.prototype);
      return buf;
    }
    function Buffer5(arg, encodingOrOffset, length) {
      if (typeof arg === "number") {
        if (typeof encodingOrOffset === "string") {
          throw new TypeError(
            'The "string" argument must be of type string. Received type number'
          );
        }
        return allocUnsafe(arg);
      }
      return from(arg, encodingOrOffset, length);
    }
    Buffer5.poolSize = 8192;
    function from(value, encodingOrOffset, length) {
      if (typeof value === "string") {
        return fromString(value, encodingOrOffset);
      }
      if (ArrayBuffer.isView(value)) {
        return fromArrayView(value);
      }
      if (value == null) {
        throw new TypeError(
          "The first argument must be one of type string, Buffer, ArrayBuffer, Array, or Array-like Object. Received type " + typeof value
        );
      }
      if (isInstance(value, ArrayBuffer) || value && isInstance(value.buffer, ArrayBuffer)) {
        return fromArrayBuffer(value, encodingOrOffset, length);
      }
      if (typeof SharedArrayBuffer !== "undefined" && (isInstance(value, SharedArrayBuffer) || value && isInstance(value.buffer, SharedArrayBuffer))) {
        return fromArrayBuffer(value, encodingOrOffset, length);
      }
      if (typeof value === "number") {
        throw new TypeError(
          'The "value" argument must not be of type number. Received type number'
        );
      }
      const valueOf = value.valueOf && value.valueOf();
      if (valueOf != null && valueOf !== value) {
        return Buffer5.from(valueOf, encodingOrOffset, length);
      }
      const b = fromObject(value);
      if (b) return b;
      if (typeof Symbol !== "undefined" && Symbol.toPrimitive != null && typeof value[Symbol.toPrimitive] === "function") {
        return Buffer5.from(value[Symbol.toPrimitive]("string"), encodingOrOffset, length);
      }
      throw new TypeError(
        "The first argument must be one of type string, Buffer, ArrayBuffer, Array, or Array-like Object. Received type " + typeof value
      );
    }
    Buffer5.from = function(value, encodingOrOffset, length) {
      return from(value, encodingOrOffset, length);
    };
    Object.setPrototypeOf(Buffer5.prototype, Uint8Array.prototype);
    Object.setPrototypeOf(Buffer5, Uint8Array);
    function assertSize(size) {
      if (typeof size !== "number") {
        throw new TypeError('"size" argument must be of type number');
      } else if (size < 0) {
        throw new RangeError('The value "' + size + '" is invalid for option "size"');
      }
    }
    function alloc(size, fill, encoding) {
      assertSize(size);
      if (size <= 0) {
        return createBuffer(size);
      }
      if (fill !== void 0) {
        return typeof encoding === "string" ? createBuffer(size).fill(fill, encoding) : createBuffer(size).fill(fill);
      }
      return createBuffer(size);
    }
    Buffer5.alloc = function(size, fill, encoding) {
      return alloc(size, fill, encoding);
    };
    function allocUnsafe(size) {
      assertSize(size);
      return createBuffer(size < 0 ? 0 : checked(size) | 0);
    }
    Buffer5.allocUnsafe = function(size) {
      return allocUnsafe(size);
    };
    Buffer5.allocUnsafeSlow = function(size) {
      return allocUnsafe(size);
    };
    function fromString(string, encoding) {
      if (typeof encoding !== "string" || encoding === "") {
        encoding = "utf8";
      }
      if (!Buffer5.isEncoding(encoding)) {
        throw new TypeError("Unknown encoding: " + encoding);
      }
      const length = byteLength(string, encoding) | 0;
      let buf = createBuffer(length);
      const actual = buf.write(string, encoding);
      if (actual !== length) {
        buf = buf.slice(0, actual);
      }
      return buf;
    }
    function fromArrayLike(array) {
      const length = array.length < 0 ? 0 : checked(array.length) | 0;
      const buf = createBuffer(length);
      for (let i = 0; i < length; i += 1) {
        buf[i] = array[i] & 255;
      }
      return buf;
    }
    function fromArrayView(arrayView) {
      if (isInstance(arrayView, Uint8Array)) {
        const copy2 = new Uint8Array(arrayView);
        return fromArrayBuffer(copy2.buffer, copy2.byteOffset, copy2.byteLength);
      }
      return fromArrayLike(arrayView);
    }
    function fromArrayBuffer(array, byteOffset, length) {
      if (byteOffset < 0 || array.byteLength < byteOffset) {
        throw new RangeError('"offset" is outside of buffer bounds');
      }
      if (array.byteLength < byteOffset + (length || 0)) {
        throw new RangeError('"length" is outside of buffer bounds');
      }
      let buf;
      if (byteOffset === void 0 && length === void 0) {
        buf = new Uint8Array(array);
      } else if (length === void 0) {
        buf = new Uint8Array(array, byteOffset);
      } else {
        buf = new Uint8Array(array, byteOffset, length);
      }
      Object.setPrototypeOf(buf, Buffer5.prototype);
      return buf;
    }
    function fromObject(obj) {
      if (Buffer5.isBuffer(obj)) {
        const len = checked(obj.length) | 0;
        const buf = createBuffer(len);
        if (buf.length === 0) {
          return buf;
        }
        obj.copy(buf, 0, 0, len);
        return buf;
      }
      if (obj.length !== void 0) {
        if (typeof obj.length !== "number" || numberIsNaN(obj.length)) {
          return createBuffer(0);
        }
        return fromArrayLike(obj);
      }
      if (obj.type === "Buffer" && Array.isArray(obj.data)) {
        return fromArrayLike(obj.data);
      }
    }
    function checked(length) {
      if (length >= K_MAX_LENGTH) {
        throw new RangeError("Attempt to allocate Buffer larger than maximum size: 0x" + K_MAX_LENGTH.toString(16) + " bytes");
      }
      return length | 0;
    }
    function SlowBuffer(length) {
      if (+length != length) {
        length = 0;
      }
      return Buffer5.alloc(+length);
    }
    Buffer5.isBuffer = function isBuffer(b) {
      return b != null && b._isBuffer === true && b !== Buffer5.prototype;
    };
    Buffer5.compare = function compare(a, b) {
      if (isInstance(a, Uint8Array)) a = Buffer5.from(a, a.offset, a.byteLength);
      if (isInstance(b, Uint8Array)) b = Buffer5.from(b, b.offset, b.byteLength);
      if (!Buffer5.isBuffer(a) || !Buffer5.isBuffer(b)) {
        throw new TypeError(
          'The "buf1", "buf2" arguments must be one of type Buffer or Uint8Array'
        );
      }
      if (a === b) return 0;
      let x = a.length;
      let y = b.length;
      for (let i = 0, len = Math.min(x, y); i < len; ++i) {
        if (a[i] !== b[i]) {
          x = a[i];
          y = b[i];
          break;
        }
      }
      if (x < y) return -1;
      if (y < x) return 1;
      return 0;
    };
    Buffer5.isEncoding = function isEncoding(encoding) {
      switch (String(encoding).toLowerCase()) {
        case "hex":
        case "utf8":
        case "utf-8":
        case "ascii":
        case "latin1":
        case "binary":
        case "base64":
        case "ucs2":
        case "ucs-2":
        case "utf16le":
        case "utf-16le":
          return true;
        default:
          return false;
      }
    };
    Buffer5.concat = function concat(list, length) {
      if (!Array.isArray(list)) {
        throw new TypeError('"list" argument must be an Array of Buffers');
      }
      if (list.length === 0) {
        return Buffer5.alloc(0);
      }
      let i;
      if (length === void 0) {
        length = 0;
        for (i = 0; i < list.length; ++i) {
          length += list[i].length;
        }
      }
      const buffer = Buffer5.allocUnsafe(length);
      let pos = 0;
      for (i = 0; i < list.length; ++i) {
        let buf = list[i];
        if (isInstance(buf, Uint8Array)) {
          if (pos + buf.length > buffer.length) {
            if (!Buffer5.isBuffer(buf)) buf = Buffer5.from(buf);
            buf.copy(buffer, pos);
          } else {
            Uint8Array.prototype.set.call(
              buffer,
              buf,
              pos
            );
          }
        } else if (!Buffer5.isBuffer(buf)) {
          throw new TypeError('"list" argument must be an Array of Buffers');
        } else {
          buf.copy(buffer, pos);
        }
        pos += buf.length;
      }
      return buffer;
    };
    function byteLength(string, encoding) {
      if (Buffer5.isBuffer(string)) {
        return string.length;
      }
      if (ArrayBuffer.isView(string) || isInstance(string, ArrayBuffer)) {
        return string.byteLength;
      }
      if (typeof string !== "string") {
        throw new TypeError(
          'The "string" argument must be one of type string, Buffer, or ArrayBuffer. Received type ' + typeof string
        );
      }
      const len = string.length;
      const mustMatch = arguments.length > 2 && arguments[2] === true;
      if (!mustMatch && len === 0) return 0;
      let loweredCase = false;
      for (; ; ) {
        switch (encoding) {
          case "ascii":
          case "latin1":
          case "binary":
            return len;
          case "utf8":
          case "utf-8":
            return utf8ToBytes2(string).length;
          case "ucs2":
          case "ucs-2":
          case "utf16le":
          case "utf-16le":
            return len * 2;
          case "hex":
            return len >>> 1;
          case "base64":
            return base64ToBytes(string).length;
          default:
            if (loweredCase) {
              return mustMatch ? -1 : utf8ToBytes2(string).length;
            }
            encoding = ("" + encoding).toLowerCase();
            loweredCase = true;
        }
      }
    }
    Buffer5.byteLength = byteLength;
    function slowToString(encoding, start, end) {
      let loweredCase = false;
      if (start === void 0 || start < 0) {
        start = 0;
      }
      if (start > this.length) {
        return "";
      }
      if (end === void 0 || end > this.length) {
        end = this.length;
      }
      if (end <= 0) {
        return "";
      }
      end >>>= 0;
      start >>>= 0;
      if (end <= start) {
        return "";
      }
      if (!encoding) encoding = "utf8";
      while (true) {
        switch (encoding) {
          case "hex":
            return hexSlice(this, start, end);
          case "utf8":
          case "utf-8":
            return utf8Slice(this, start, end);
          case "ascii":
            return asciiSlice(this, start, end);
          case "latin1":
          case "binary":
            return latin1Slice(this, start, end);
          case "base64":
            return base64Slice(this, start, end);
          case "ucs2":
          case "ucs-2":
          case "utf16le":
          case "utf-16le":
            return utf16leSlice(this, start, end);
          default:
            if (loweredCase) throw new TypeError("Unknown encoding: " + encoding);
            encoding = (encoding + "").toLowerCase();
            loweredCase = true;
        }
      }
    }
    Buffer5.prototype._isBuffer = true;
    function swap(b, n, m) {
      const i = b[n];
      b[n] = b[m];
      b[m] = i;
    }
    Buffer5.prototype.swap16 = function swap16() {
      const len = this.length;
      if (len % 2 !== 0) {
        throw new RangeError("Buffer size must be a multiple of 16-bits");
      }
      for (let i = 0; i < len; i += 2) {
        swap(this, i, i + 1);
      }
      return this;
    };
    Buffer5.prototype.swap32 = function swap32() {
      const len = this.length;
      if (len % 4 !== 0) {
        throw new RangeError("Buffer size must be a multiple of 32-bits");
      }
      for (let i = 0; i < len; i += 4) {
        swap(this, i, i + 3);
        swap(this, i + 1, i + 2);
      }
      return this;
    };
    Buffer5.prototype.swap64 = function swap64() {
      const len = this.length;
      if (len % 8 !== 0) {
        throw new RangeError("Buffer size must be a multiple of 64-bits");
      }
      for (let i = 0; i < len; i += 8) {
        swap(this, i, i + 7);
        swap(this, i + 1, i + 6);
        swap(this, i + 2, i + 5);
        swap(this, i + 3, i + 4);
      }
      return this;
    };
    Buffer5.prototype.toString = function toString2() {
      const length = this.length;
      if (length === 0) return "";
      if (arguments.length === 0) return utf8Slice(this, 0, length);
      return slowToString.apply(this, arguments);
    };
    Buffer5.prototype.toLocaleString = Buffer5.prototype.toString;
    Buffer5.prototype.equals = function equals(b) {
      if (!Buffer5.isBuffer(b)) throw new TypeError("Argument must be a Buffer");
      if (this === b) return true;
      return Buffer5.compare(this, b) === 0;
    };
    Buffer5.prototype.inspect = function inspect() {
      let str = "";
      const max = exports.INSPECT_MAX_BYTES;
      str = this.toString("hex", 0, max).replace(/(.{2})/g, "$1 ").trim();
      if (this.length > max) str += " ... ";
      return "<Buffer " + str + ">";
    };
    if (customInspectSymbol) {
      Buffer5.prototype[customInspectSymbol] = Buffer5.prototype.inspect;
    }
    Buffer5.prototype.compare = function compare(target, start, end, thisStart, thisEnd) {
      if (isInstance(target, Uint8Array)) {
        target = Buffer5.from(target, target.offset, target.byteLength);
      }
      if (!Buffer5.isBuffer(target)) {
        throw new TypeError(
          'The "target" argument must be one of type Buffer or Uint8Array. Received type ' + typeof target
        );
      }
      if (start === void 0) {
        start = 0;
      }
      if (end === void 0) {
        end = target ? target.length : 0;
      }
      if (thisStart === void 0) {
        thisStart = 0;
      }
      if (thisEnd === void 0) {
        thisEnd = this.length;
      }
      if (start < 0 || end > target.length || thisStart < 0 || thisEnd > this.length) {
        throw new RangeError("out of range index");
      }
      if (thisStart >= thisEnd && start >= end) {
        return 0;
      }
      if (thisStart >= thisEnd) {
        return -1;
      }
      if (start >= end) {
        return 1;
      }
      start >>>= 0;
      end >>>= 0;
      thisStart >>>= 0;
      thisEnd >>>= 0;
      if (this === target) return 0;
      let x = thisEnd - thisStart;
      let y = end - start;
      const len = Math.min(x, y);
      const thisCopy = this.slice(thisStart, thisEnd);
      const targetCopy = target.slice(start, end);
      for (let i = 0; i < len; ++i) {
        if (thisCopy[i] !== targetCopy[i]) {
          x = thisCopy[i];
          y = targetCopy[i];
          break;
        }
      }
      if (x < y) return -1;
      if (y < x) return 1;
      return 0;
    };
    function bidirectionalIndexOf(buffer, val, byteOffset, encoding, dir) {
      if (buffer.length === 0) return -1;
      if (typeof byteOffset === "string") {
        encoding = byteOffset;
        byteOffset = 0;
      } else if (byteOffset > 2147483647) {
        byteOffset = 2147483647;
      } else if (byteOffset < -2147483648) {
        byteOffset = -2147483648;
      }
      byteOffset = +byteOffset;
      if (numberIsNaN(byteOffset)) {
        byteOffset = dir ? 0 : buffer.length - 1;
      }
      if (byteOffset < 0) byteOffset = buffer.length + byteOffset;
      if (byteOffset >= buffer.length) {
        if (dir) return -1;
        else byteOffset = buffer.length - 1;
      } else if (byteOffset < 0) {
        if (dir) byteOffset = 0;
        else return -1;
      }
      if (typeof val === "string") {
        val = Buffer5.from(val, encoding);
      }
      if (Buffer5.isBuffer(val)) {
        if (val.length === 0) {
          return -1;
        }
        return arrayIndexOf(buffer, val, byteOffset, encoding, dir);
      } else if (typeof val === "number") {
        val = val & 255;
        if (typeof Uint8Array.prototype.indexOf === "function") {
          if (dir) {
            return Uint8Array.prototype.indexOf.call(buffer, val, byteOffset);
          } else {
            return Uint8Array.prototype.lastIndexOf.call(buffer, val, byteOffset);
          }
        }
        return arrayIndexOf(buffer, [val], byteOffset, encoding, dir);
      }
      throw new TypeError("val must be string, number or Buffer");
    }
    function arrayIndexOf(arr, val, byteOffset, encoding, dir) {
      let indexSize = 1;
      let arrLength = arr.length;
      let valLength = val.length;
      if (encoding !== void 0) {
        encoding = String(encoding).toLowerCase();
        if (encoding === "ucs2" || encoding === "ucs-2" || encoding === "utf16le" || encoding === "utf-16le") {
          if (arr.length < 2 || val.length < 2) {
            return -1;
          }
          indexSize = 2;
          arrLength /= 2;
          valLength /= 2;
          byteOffset /= 2;
        }
      }
      function read(buf, i2) {
        if (indexSize === 1) {
          return buf[i2];
        } else {
          return buf.readUInt16BE(i2 * indexSize);
        }
      }
      let i;
      if (dir) {
        let foundIndex = -1;
        for (i = byteOffset; i < arrLength; i++) {
          if (read(arr, i) === read(val, foundIndex === -1 ? 0 : i - foundIndex)) {
            if (foundIndex === -1) foundIndex = i;
            if (i - foundIndex + 1 === valLength) return foundIndex * indexSize;
          } else {
            if (foundIndex !== -1) i -= i - foundIndex;
            foundIndex = -1;
          }
        }
      } else {
        if (byteOffset + valLength > arrLength) byteOffset = arrLength - valLength;
        for (i = byteOffset; i >= 0; i--) {
          let found = true;
          for (let j = 0; j < valLength; j++) {
            if (read(arr, i + j) !== read(val, j)) {
              found = false;
              break;
            }
          }
          if (found) return i;
        }
      }
      return -1;
    }
    Buffer5.prototype.includes = function includes2(val, byteOffset, encoding) {
      return this.indexOf(val, byteOffset, encoding) !== -1;
    };
    Buffer5.prototype.indexOf = function indexOf(val, byteOffset, encoding) {
      return bidirectionalIndexOf(this, val, byteOffset, encoding, true);
    };
    Buffer5.prototype.lastIndexOf = function lastIndexOf(val, byteOffset, encoding) {
      return bidirectionalIndexOf(this, val, byteOffset, encoding, false);
    };
    function hexWrite(buf, string, offset, length) {
      offset = Number(offset) || 0;
      const remaining = buf.length - offset;
      if (!length) {
        length = remaining;
      } else {
        length = Number(length);
        if (length > remaining) {
          length = remaining;
        }
      }
      const strLen = string.length;
      if (length > strLen / 2) {
        length = strLen / 2;
      }
      let i;
      for (i = 0; i < length; ++i) {
        const parsed = parseInt(string.substr(i * 2, 2), 16);
        if (numberIsNaN(parsed)) return i;
        buf[offset + i] = parsed;
      }
      return i;
    }
    function utf8Write(buf, string, offset, length) {
      return blitBuffer(utf8ToBytes2(string, buf.length - offset), buf, offset, length);
    }
    function asciiWrite(buf, string, offset, length) {
      return blitBuffer(asciiToBytes(string), buf, offset, length);
    }
    function base64Write(buf, string, offset, length) {
      return blitBuffer(base64ToBytes(string), buf, offset, length);
    }
    function ucs2Write(buf, string, offset, length) {
      return blitBuffer(utf16leToBytes(string, buf.length - offset), buf, offset, length);
    }
    Buffer5.prototype.write = function write(string, offset, length, encoding) {
      if (offset === void 0) {
        encoding = "utf8";
        length = this.length;
        offset = 0;
      } else if (length === void 0 && typeof offset === "string") {
        encoding = offset;
        length = this.length;
        offset = 0;
      } else if (isFinite(offset)) {
        offset = offset >>> 0;
        if (isFinite(length)) {
          length = length >>> 0;
          if (encoding === void 0) encoding = "utf8";
        } else {
          encoding = length;
          length = void 0;
        }
      } else {
        throw new Error(
          "Buffer.write(string, encoding, offset[, length]) is no longer supported"
        );
      }
      const remaining = this.length - offset;
      if (length === void 0 || length > remaining) length = remaining;
      if (string.length > 0 && (length < 0 || offset < 0) || offset > this.length) {
        throw new RangeError("Attempt to write outside buffer bounds");
      }
      if (!encoding) encoding = "utf8";
      let loweredCase = false;
      for (; ; ) {
        switch (encoding) {
          case "hex":
            return hexWrite(this, string, offset, length);
          case "utf8":
          case "utf-8":
            return utf8Write(this, string, offset, length);
          case "ascii":
          case "latin1":
          case "binary":
            return asciiWrite(this, string, offset, length);
          case "base64":
            return base64Write(this, string, offset, length);
          case "ucs2":
          case "ucs-2":
          case "utf16le":
          case "utf-16le":
            return ucs2Write(this, string, offset, length);
          default:
            if (loweredCase) throw new TypeError("Unknown encoding: " + encoding);
            encoding = ("" + encoding).toLowerCase();
            loweredCase = true;
        }
      }
    };
    Buffer5.prototype.toJSON = function toJSON() {
      return {
        type: "Buffer",
        data: Array.prototype.slice.call(this._arr || this, 0)
      };
    };
    function base64Slice(buf, start, end) {
      if (start === 0 && end === buf.length) {
        return base64.fromByteArray(buf);
      } else {
        return base64.fromByteArray(buf.slice(start, end));
      }
    }
    function utf8Slice(buf, start, end) {
      end = Math.min(buf.length, end);
      const res = [];
      let i = start;
      while (i < end) {
        const firstByte = buf[i];
        let codePoint = null;
        let bytesPerSequence = firstByte > 239 ? 4 : firstByte > 223 ? 3 : firstByte > 191 ? 2 : 1;
        if (i + bytesPerSequence <= end) {
          let secondByte, thirdByte, fourthByte, tempCodePoint;
          switch (bytesPerSequence) {
            case 1:
              if (firstByte < 128) {
                codePoint = firstByte;
              }
              break;
            case 2:
              secondByte = buf[i + 1];
              if ((secondByte & 192) === 128) {
                tempCodePoint = (firstByte & 31) << 6 | secondByte & 63;
                if (tempCodePoint > 127) {
                  codePoint = tempCodePoint;
                }
              }
              break;
            case 3:
              secondByte = buf[i + 1];
              thirdByte = buf[i + 2];
              if ((secondByte & 192) === 128 && (thirdByte & 192) === 128) {
                tempCodePoint = (firstByte & 15) << 12 | (secondByte & 63) << 6 | thirdByte & 63;
                if (tempCodePoint > 2047 && (tempCodePoint < 55296 || tempCodePoint > 57343)) {
                  codePoint = tempCodePoint;
                }
              }
              break;
            case 4:
              secondByte = buf[i + 1];
              thirdByte = buf[i + 2];
              fourthByte = buf[i + 3];
              if ((secondByte & 192) === 128 && (thirdByte & 192) === 128 && (fourthByte & 192) === 128) {
                tempCodePoint = (firstByte & 15) << 18 | (secondByte & 63) << 12 | (thirdByte & 63) << 6 | fourthByte & 63;
                if (tempCodePoint > 65535 && tempCodePoint < 1114112) {
                  codePoint = tempCodePoint;
                }
              }
          }
        }
        if (codePoint === null) {
          codePoint = 65533;
          bytesPerSequence = 1;
        } else if (codePoint > 65535) {
          codePoint -= 65536;
          res.push(codePoint >>> 10 & 1023 | 55296);
          codePoint = 56320 | codePoint & 1023;
        }
        res.push(codePoint);
        i += bytesPerSequence;
      }
      return decodeCodePointsArray(res);
    }
    var MAX_ARGUMENTS_LENGTH = 4096;
    function decodeCodePointsArray(codePoints) {
      const len = codePoints.length;
      if (len <= MAX_ARGUMENTS_LENGTH) {
        return String.fromCharCode.apply(String, codePoints);
      }
      let res = "";
      let i = 0;
      while (i < len) {
        res += String.fromCharCode.apply(
          String,
          codePoints.slice(i, i += MAX_ARGUMENTS_LENGTH)
        );
      }
      return res;
    }
    function asciiSlice(buf, start, end) {
      let ret = "";
      end = Math.min(buf.length, end);
      for (let i = start; i < end; ++i) {
        ret += String.fromCharCode(buf[i] & 127);
      }
      return ret;
    }
    function latin1Slice(buf, start, end) {
      let ret = "";
      end = Math.min(buf.length, end);
      for (let i = start; i < end; ++i) {
        ret += String.fromCharCode(buf[i]);
      }
      return ret;
    }
    function hexSlice(buf, start, end) {
      const len = buf.length;
      if (!start || start < 0) start = 0;
      if (!end || end < 0 || end > len) end = len;
      let out = "";
      for (let i = start; i < end; ++i) {
        out += hexSliceLookupTable[buf[i]];
      }
      return out;
    }
    function utf16leSlice(buf, start, end) {
      const bytes = buf.slice(start, end);
      let res = "";
      for (let i = 0; i < bytes.length - 1; i += 2) {
        res += String.fromCharCode(bytes[i] + bytes[i + 1] * 256);
      }
      return res;
    }
    Buffer5.prototype.slice = function slice(start, end) {
      const len = this.length;
      start = ~~start;
      end = end === void 0 ? len : ~~end;
      if (start < 0) {
        start += len;
        if (start < 0) start = 0;
      } else if (start > len) {
        start = len;
      }
      if (end < 0) {
        end += len;
        if (end < 0) end = 0;
      } else if (end > len) {
        end = len;
      }
      if (end < start) end = start;
      const newBuf = this.subarray(start, end);
      Object.setPrototypeOf(newBuf, Buffer5.prototype);
      return newBuf;
    };
    function checkOffset(offset, ext, length) {
      if (offset % 1 !== 0 || offset < 0) throw new RangeError("offset is not uint");
      if (offset + ext > length) throw new RangeError("Trying to access beyond buffer length");
    }
    Buffer5.prototype.readUintLE = Buffer5.prototype.readUIntLE = function readUIntLE(offset, byteLength2, noAssert) {
      offset = offset >>> 0;
      byteLength2 = byteLength2 >>> 0;
      if (!noAssert) checkOffset(offset, byteLength2, this.length);
      let val = this[offset];
      let mul3 = 1;
      let i = 0;
      while (++i < byteLength2 && (mul3 *= 256)) {
        val += this[offset + i] * mul3;
      }
      return val;
    };
    Buffer5.prototype.readUintBE = Buffer5.prototype.readUIntBE = function readUIntBE(offset, byteLength2, noAssert) {
      offset = offset >>> 0;
      byteLength2 = byteLength2 >>> 0;
      if (!noAssert) {
        checkOffset(offset, byteLength2, this.length);
      }
      let val = this[offset + --byteLength2];
      let mul3 = 1;
      while (byteLength2 > 0 && (mul3 *= 256)) {
        val += this[offset + --byteLength2] * mul3;
      }
      return val;
    };
    Buffer5.prototype.readUint8 = Buffer5.prototype.readUInt8 = function readUInt8(offset, noAssert) {
      offset = offset >>> 0;
      if (!noAssert) checkOffset(offset, 1, this.length);
      return this[offset];
    };
    Buffer5.prototype.readUint16LE = Buffer5.prototype.readUInt16LE = function readUInt16LE(offset, noAssert) {
      offset = offset >>> 0;
      if (!noAssert) checkOffset(offset, 2, this.length);
      return this[offset] | this[offset + 1] << 8;
    };
    Buffer5.prototype.readUint16BE = Buffer5.prototype.readUInt16BE = function readUInt16BE(offset, noAssert) {
      offset = offset >>> 0;
      if (!noAssert) checkOffset(offset, 2, this.length);
      return this[offset] << 8 | this[offset + 1];
    };
    Buffer5.prototype.readUint32LE = Buffer5.prototype.readUInt32LE = function readUInt32LE(offset, noAssert) {
      offset = offset >>> 0;
      if (!noAssert) checkOffset(offset, 4, this.length);
      return (this[offset] | this[offset + 1] << 8 | this[offset + 2] << 16) + this[offset + 3] * 16777216;
    };
    Buffer5.prototype.readUint32BE = Buffer5.prototype.readUInt32BE = function readUInt32BE(offset, noAssert) {
      offset = offset >>> 0;
      if (!noAssert) checkOffset(offset, 4, this.length);
      return this[offset] * 16777216 + (this[offset + 1] << 16 | this[offset + 2] << 8 | this[offset + 3]);
    };
    Buffer5.prototype.readBigUInt64LE = defineBigIntMethod(function readBigUInt64LE(offset) {
      offset = offset >>> 0;
      validateNumber(offset, "offset");
      const first = this[offset];
      const last = this[offset + 7];
      if (first === void 0 || last === void 0) {
        boundsError(offset, this.length - 8);
      }
      const lo = first + this[++offset] * 2 ** 8 + this[++offset] * 2 ** 16 + this[++offset] * 2 ** 24;
      const hi = this[++offset] + this[++offset] * 2 ** 8 + this[++offset] * 2 ** 16 + last * 2 ** 24;
      return BigInt(lo) + (BigInt(hi) << BigInt(32));
    });
    Buffer5.prototype.readBigUInt64BE = defineBigIntMethod(function readBigUInt64BE(offset) {
      offset = offset >>> 0;
      validateNumber(offset, "offset");
      const first = this[offset];
      const last = this[offset + 7];
      if (first === void 0 || last === void 0) {
        boundsError(offset, this.length - 8);
      }
      const hi = first * 2 ** 24 + this[++offset] * 2 ** 16 + this[++offset] * 2 ** 8 + this[++offset];
      const lo = this[++offset] * 2 ** 24 + this[++offset] * 2 ** 16 + this[++offset] * 2 ** 8 + last;
      return (BigInt(hi) << BigInt(32)) + BigInt(lo);
    });
    Buffer5.prototype.readIntLE = function readIntLE(offset, byteLength2, noAssert) {
      offset = offset >>> 0;
      byteLength2 = byteLength2 >>> 0;
      if (!noAssert) checkOffset(offset, byteLength2, this.length);
      let val = this[offset];
      let mul3 = 1;
      let i = 0;
      while (++i < byteLength2 && (mul3 *= 256)) {
        val += this[offset + i] * mul3;
      }
      mul3 *= 128;
      if (val >= mul3) val -= Math.pow(2, 8 * byteLength2);
      return val;
    };
    Buffer5.prototype.readIntBE = function readIntBE(offset, byteLength2, noAssert) {
      offset = offset >>> 0;
      byteLength2 = byteLength2 >>> 0;
      if (!noAssert) checkOffset(offset, byteLength2, this.length);
      let i = byteLength2;
      let mul3 = 1;
      let val = this[offset + --i];
      while (i > 0 && (mul3 *= 256)) {
        val += this[offset + --i] * mul3;
      }
      mul3 *= 128;
      if (val >= mul3) val -= Math.pow(2, 8 * byteLength2);
      return val;
    };
    Buffer5.prototype.readInt8 = function readInt8(offset, noAssert) {
      offset = offset >>> 0;
      if (!noAssert) checkOffset(offset, 1, this.length);
      if (!(this[offset] & 128)) return this[offset];
      return (255 - this[offset] + 1) * -1;
    };
    Buffer5.prototype.readInt16LE = function readInt16LE(offset, noAssert) {
      offset = offset >>> 0;
      if (!noAssert) checkOffset(offset, 2, this.length);
      const val = this[offset] | this[offset + 1] << 8;
      return val & 32768 ? val | 4294901760 : val;
    };
    Buffer5.prototype.readInt16BE = function readInt16BE(offset, noAssert) {
      offset = offset >>> 0;
      if (!noAssert) checkOffset(offset, 2, this.length);
      const val = this[offset + 1] | this[offset] << 8;
      return val & 32768 ? val | 4294901760 : val;
    };
    Buffer5.prototype.readInt32LE = function readInt32LE(offset, noAssert) {
      offset = offset >>> 0;
      if (!noAssert) checkOffset(offset, 4, this.length);
      return this[offset] | this[offset + 1] << 8 | this[offset + 2] << 16 | this[offset + 3] << 24;
    };
    Buffer5.prototype.readInt32BE = function readInt32BE(offset, noAssert) {
      offset = offset >>> 0;
      if (!noAssert) checkOffset(offset, 4, this.length);
      return this[offset] << 24 | this[offset + 1] << 16 | this[offset + 2] << 8 | this[offset + 3];
    };
    Buffer5.prototype.readBigInt64LE = defineBigIntMethod(function readBigInt64LE(offset) {
      offset = offset >>> 0;
      validateNumber(offset, "offset");
      const first = this[offset];
      const last = this[offset + 7];
      if (first === void 0 || last === void 0) {
        boundsError(offset, this.length - 8);
      }
      const val = this[offset + 4] + this[offset + 5] * 2 ** 8 + this[offset + 6] * 2 ** 16 + (last << 24);
      return (BigInt(val) << BigInt(32)) + BigInt(first + this[++offset] * 2 ** 8 + this[++offset] * 2 ** 16 + this[++offset] * 2 ** 24);
    });
    Buffer5.prototype.readBigInt64BE = defineBigIntMethod(function readBigInt64BE(offset) {
      offset = offset >>> 0;
      validateNumber(offset, "offset");
      const first = this[offset];
      const last = this[offset + 7];
      if (first === void 0 || last === void 0) {
        boundsError(offset, this.length - 8);
      }
      const val = (first << 24) + // Overflow
      this[++offset] * 2 ** 16 + this[++offset] * 2 ** 8 + this[++offset];
      return (BigInt(val) << BigInt(32)) + BigInt(this[++offset] * 2 ** 24 + this[++offset] * 2 ** 16 + this[++offset] * 2 ** 8 + last);
    });
    Buffer5.prototype.readFloatLE = function readFloatLE(offset, noAssert) {
      offset = offset >>> 0;
      if (!noAssert) checkOffset(offset, 4, this.length);
      return ieee754.read(this, offset, true, 23, 4);
    };
    Buffer5.prototype.readFloatBE = function readFloatBE(offset, noAssert) {
      offset = offset >>> 0;
      if (!noAssert) checkOffset(offset, 4, this.length);
      return ieee754.read(this, offset, false, 23, 4);
    };
    Buffer5.prototype.readDoubleLE = function readDoubleLE(offset, noAssert) {
      offset = offset >>> 0;
      if (!noAssert) checkOffset(offset, 8, this.length);
      return ieee754.read(this, offset, true, 52, 8);
    };
    Buffer5.prototype.readDoubleBE = function readDoubleBE(offset, noAssert) {
      offset = offset >>> 0;
      if (!noAssert) checkOffset(offset, 8, this.length);
      return ieee754.read(this, offset, false, 52, 8);
    };
    function checkInt(buf, value, offset, ext, max, min) {
      if (!Buffer5.isBuffer(buf)) throw new TypeError('"buffer" argument must be a Buffer instance');
      if (value > max || value < min) throw new RangeError('"value" argument is out of bounds');
      if (offset + ext > buf.length) throw new RangeError("Index out of range");
    }
    Buffer5.prototype.writeUintLE = Buffer5.prototype.writeUIntLE = function writeUIntLE(value, offset, byteLength2, noAssert) {
      value = +value;
      offset = offset >>> 0;
      byteLength2 = byteLength2 >>> 0;
      if (!noAssert) {
        const maxBytes = Math.pow(2, 8 * byteLength2) - 1;
        checkInt(this, value, offset, byteLength2, maxBytes, 0);
      }
      let mul3 = 1;
      let i = 0;
      this[offset] = value & 255;
      while (++i < byteLength2 && (mul3 *= 256)) {
        this[offset + i] = value / mul3 & 255;
      }
      return offset + byteLength2;
    };
    Buffer5.prototype.writeUintBE = Buffer5.prototype.writeUIntBE = function writeUIntBE(value, offset, byteLength2, noAssert) {
      value = +value;
      offset = offset >>> 0;
      byteLength2 = byteLength2 >>> 0;
      if (!noAssert) {
        const maxBytes = Math.pow(2, 8 * byteLength2) - 1;
        checkInt(this, value, offset, byteLength2, maxBytes, 0);
      }
      let i = byteLength2 - 1;
      let mul3 = 1;
      this[offset + i] = value & 255;
      while (--i >= 0 && (mul3 *= 256)) {
        this[offset + i] = value / mul3 & 255;
      }
      return offset + byteLength2;
    };
    Buffer5.prototype.writeUint8 = Buffer5.prototype.writeUInt8 = function writeUInt8(value, offset, noAssert) {
      value = +value;
      offset = offset >>> 0;
      if (!noAssert) checkInt(this, value, offset, 1, 255, 0);
      this[offset] = value & 255;
      return offset + 1;
    };
    Buffer5.prototype.writeUint16LE = Buffer5.prototype.writeUInt16LE = function writeUInt16LE(value, offset, noAssert) {
      value = +value;
      offset = offset >>> 0;
      if (!noAssert) checkInt(this, value, offset, 2, 65535, 0);
      this[offset] = value & 255;
      this[offset + 1] = value >>> 8;
      return offset + 2;
    };
    Buffer5.prototype.writeUint16BE = Buffer5.prototype.writeUInt16BE = function writeUInt16BE(value, offset, noAssert) {
      value = +value;
      offset = offset >>> 0;
      if (!noAssert) checkInt(this, value, offset, 2, 65535, 0);
      this[offset] = value >>> 8;
      this[offset + 1] = value & 255;
      return offset + 2;
    };
    Buffer5.prototype.writeUint32LE = Buffer5.prototype.writeUInt32LE = function writeUInt32LE(value, offset, noAssert) {
      value = +value;
      offset = offset >>> 0;
      if (!noAssert) checkInt(this, value, offset, 4, 4294967295, 0);
      this[offset + 3] = value >>> 24;
      this[offset + 2] = value >>> 16;
      this[offset + 1] = value >>> 8;
      this[offset] = value & 255;
      return offset + 4;
    };
    Buffer5.prototype.writeUint32BE = Buffer5.prototype.writeUInt32BE = function writeUInt32BE(value, offset, noAssert) {
      value = +value;
      offset = offset >>> 0;
      if (!noAssert) checkInt(this, value, offset, 4, 4294967295, 0);
      this[offset] = value >>> 24;
      this[offset + 1] = value >>> 16;
      this[offset + 2] = value >>> 8;
      this[offset + 3] = value & 255;
      return offset + 4;
    };
    function wrtBigUInt64LE(buf, value, offset, min, max) {
      checkIntBI(value, min, max, buf, offset, 7);
      let lo = Number(value & BigInt(4294967295));
      buf[offset++] = lo;
      lo = lo >> 8;
      buf[offset++] = lo;
      lo = lo >> 8;
      buf[offset++] = lo;
      lo = lo >> 8;
      buf[offset++] = lo;
      let hi = Number(value >> BigInt(32) & BigInt(4294967295));
      buf[offset++] = hi;
      hi = hi >> 8;
      buf[offset++] = hi;
      hi = hi >> 8;
      buf[offset++] = hi;
      hi = hi >> 8;
      buf[offset++] = hi;
      return offset;
    }
    function wrtBigUInt64BE(buf, value, offset, min, max) {
      checkIntBI(value, min, max, buf, offset, 7);
      let lo = Number(value & BigInt(4294967295));
      buf[offset + 7] = lo;
      lo = lo >> 8;
      buf[offset + 6] = lo;
      lo = lo >> 8;
      buf[offset + 5] = lo;
      lo = lo >> 8;
      buf[offset + 4] = lo;
      let hi = Number(value >> BigInt(32) & BigInt(4294967295));
      buf[offset + 3] = hi;
      hi = hi >> 8;
      buf[offset + 2] = hi;
      hi = hi >> 8;
      buf[offset + 1] = hi;
      hi = hi >> 8;
      buf[offset] = hi;
      return offset + 8;
    }
    Buffer5.prototype.writeBigUInt64LE = defineBigIntMethod(function writeBigUInt64LE(value, offset = 0) {
      return wrtBigUInt64LE(this, value, offset, BigInt(0), BigInt("0xffffffffffffffff"));
    });
    Buffer5.prototype.writeBigUInt64BE = defineBigIntMethod(function writeBigUInt64BE(value, offset = 0) {
      return wrtBigUInt64BE(this, value, offset, BigInt(0), BigInt("0xffffffffffffffff"));
    });
    Buffer5.prototype.writeIntLE = function writeIntLE(value, offset, byteLength2, noAssert) {
      value = +value;
      offset = offset >>> 0;
      if (!noAssert) {
        const limit = Math.pow(2, 8 * byteLength2 - 1);
        checkInt(this, value, offset, byteLength2, limit - 1, -limit);
      }
      let i = 0;
      let mul3 = 1;
      let sub = 0;
      this[offset] = value & 255;
      while (++i < byteLength2 && (mul3 *= 256)) {
        if (value < 0 && sub === 0 && this[offset + i - 1] !== 0) {
          sub = 1;
        }
        this[offset + i] = (value / mul3 >> 0) - sub & 255;
      }
      return offset + byteLength2;
    };
    Buffer5.prototype.writeIntBE = function writeIntBE(value, offset, byteLength2, noAssert) {
      value = +value;
      offset = offset >>> 0;
      if (!noAssert) {
        const limit = Math.pow(2, 8 * byteLength2 - 1);
        checkInt(this, value, offset, byteLength2, limit - 1, -limit);
      }
      let i = byteLength2 - 1;
      let mul3 = 1;
      let sub = 0;
      this[offset + i] = value & 255;
      while (--i >= 0 && (mul3 *= 256)) {
        if (value < 0 && sub === 0 && this[offset + i + 1] !== 0) {
          sub = 1;
        }
        this[offset + i] = (value / mul3 >> 0) - sub & 255;
      }
      return offset + byteLength2;
    };
    Buffer5.prototype.writeInt8 = function writeInt8(value, offset, noAssert) {
      value = +value;
      offset = offset >>> 0;
      if (!noAssert) checkInt(this, value, offset, 1, 127, -128);
      if (value < 0) value = 255 + value + 1;
      this[offset] = value & 255;
      return offset + 1;
    };
    Buffer5.prototype.writeInt16LE = function writeInt16LE(value, offset, noAssert) {
      value = +value;
      offset = offset >>> 0;
      if (!noAssert) checkInt(this, value, offset, 2, 32767, -32768);
      this[offset] = value & 255;
      this[offset + 1] = value >>> 8;
      return offset + 2;
    };
    Buffer5.prototype.writeInt16BE = function writeInt16BE(value, offset, noAssert) {
      value = +value;
      offset = offset >>> 0;
      if (!noAssert) checkInt(this, value, offset, 2, 32767, -32768);
      this[offset] = value >>> 8;
      this[offset + 1] = value & 255;
      return offset + 2;
    };
    Buffer5.prototype.writeInt32LE = function writeInt32LE(value, offset, noAssert) {
      value = +value;
      offset = offset >>> 0;
      if (!noAssert) checkInt(this, value, offset, 4, 2147483647, -2147483648);
      this[offset] = value & 255;
      this[offset + 1] = value >>> 8;
      this[offset + 2] = value >>> 16;
      this[offset + 3] = value >>> 24;
      return offset + 4;
    };
    Buffer5.prototype.writeInt32BE = function writeInt32BE(value, offset, noAssert) {
      value = +value;
      offset = offset >>> 0;
      if (!noAssert) checkInt(this, value, offset, 4, 2147483647, -2147483648);
      if (value < 0) value = 4294967295 + value + 1;
      this[offset] = value >>> 24;
      this[offset + 1] = value >>> 16;
      this[offset + 2] = value >>> 8;
      this[offset + 3] = value & 255;
      return offset + 4;
    };
    Buffer5.prototype.writeBigInt64LE = defineBigIntMethod(function writeBigInt64LE(value, offset = 0) {
      return wrtBigUInt64LE(this, value, offset, -BigInt("0x8000000000000000"), BigInt("0x7fffffffffffffff"));
    });
    Buffer5.prototype.writeBigInt64BE = defineBigIntMethod(function writeBigInt64BE(value, offset = 0) {
      return wrtBigUInt64BE(this, value, offset, -BigInt("0x8000000000000000"), BigInt("0x7fffffffffffffff"));
    });
    function checkIEEE754(buf, value, offset, ext, max, min) {
      if (offset + ext > buf.length) throw new RangeError("Index out of range");
      if (offset < 0) throw new RangeError("Index out of range");
    }
    function writeFloat(buf, value, offset, littleEndian, noAssert) {
      value = +value;
      offset = offset >>> 0;
      if (!noAssert) {
        checkIEEE754(buf, value, offset, 4, 34028234663852886e22, -34028234663852886e22);
      }
      ieee754.write(buf, value, offset, littleEndian, 23, 4);
      return offset + 4;
    }
    Buffer5.prototype.writeFloatLE = function writeFloatLE(value, offset, noAssert) {
      return writeFloat(this, value, offset, true, noAssert);
    };
    Buffer5.prototype.writeFloatBE = function writeFloatBE(value, offset, noAssert) {
      return writeFloat(this, value, offset, false, noAssert);
    };
    function writeDouble(buf, value, offset, littleEndian, noAssert) {
      value = +value;
      offset = offset >>> 0;
      if (!noAssert) {
        checkIEEE754(buf, value, offset, 8, 17976931348623157e292, -17976931348623157e292);
      }
      ieee754.write(buf, value, offset, littleEndian, 52, 8);
      return offset + 8;
    }
    Buffer5.prototype.writeDoubleLE = function writeDoubleLE(value, offset, noAssert) {
      return writeDouble(this, value, offset, true, noAssert);
    };
    Buffer5.prototype.writeDoubleBE = function writeDoubleBE(value, offset, noAssert) {
      return writeDouble(this, value, offset, false, noAssert);
    };
    Buffer5.prototype.copy = function copy2(target, targetStart, start, end) {
      if (!Buffer5.isBuffer(target)) throw new TypeError("argument should be a Buffer");
      if (!start) start = 0;
      if (!end && end !== 0) end = this.length;
      if (targetStart >= target.length) targetStart = target.length;
      if (!targetStart) targetStart = 0;
      if (end > 0 && end < start) end = start;
      if (end === start) return 0;
      if (target.length === 0 || this.length === 0) return 0;
      if (targetStart < 0) {
        throw new RangeError("targetStart out of bounds");
      }
      if (start < 0 || start >= this.length) throw new RangeError("Index out of range");
      if (end < 0) throw new RangeError("sourceEnd out of bounds");
      if (end > this.length) end = this.length;
      if (target.length - targetStart < end - start) {
        end = target.length - targetStart + start;
      }
      const len = end - start;
      if (this === target && typeof Uint8Array.prototype.copyWithin === "function") {
        this.copyWithin(targetStart, start, end);
      } else {
        Uint8Array.prototype.set.call(
          target,
          this.subarray(start, end),
          targetStart
        );
      }
      return len;
    };
    Buffer5.prototype.fill = function fill(val, start, end, encoding) {
      if (typeof val === "string") {
        if (typeof start === "string") {
          encoding = start;
          start = 0;
          end = this.length;
        } else if (typeof end === "string") {
          encoding = end;
          end = this.length;
        }
        if (encoding !== void 0 && typeof encoding !== "string") {
          throw new TypeError("encoding must be a string");
        }
        if (typeof encoding === "string" && !Buffer5.isEncoding(encoding)) {
          throw new TypeError("Unknown encoding: " + encoding);
        }
        if (val.length === 1) {
          const code = val.charCodeAt(0);
          if (encoding === "utf8" && code < 128 || encoding === "latin1") {
            val = code;
          }
        }
      } else if (typeof val === "number") {
        val = val & 255;
      } else if (typeof val === "boolean") {
        val = Number(val);
      }
      if (start < 0 || this.length < start || this.length < end) {
        throw new RangeError("Out of range index");
      }
      if (end <= start) {
        return this;
      }
      start = start >>> 0;
      end = end === void 0 ? this.length : end >>> 0;
      if (!val) val = 0;
      let i;
      if (typeof val === "number") {
        for (i = start; i < end; ++i) {
          this[i] = val;
        }
      } else {
        const bytes = Buffer5.isBuffer(val) ? val : Buffer5.from(val, encoding);
        const len = bytes.length;
        if (len === 0) {
          throw new TypeError('The value "' + val + '" is invalid for argument "value"');
        }
        for (i = 0; i < end - start; ++i) {
          this[i + start] = bytes[i % len];
        }
      }
      return this;
    };
    var errors = {};
    function E(sym, getMessage, Base) {
      errors[sym] = class NodeError extends Base {
        constructor() {
          super();
          Object.defineProperty(this, "message", {
            value: getMessage.apply(this, arguments),
            writable: true,
            configurable: true
          });
          this.name = `${this.name} [${sym}]`;
          this.stack;
          delete this.name;
        }
        get code() {
          return sym;
        }
        set code(value) {
          Object.defineProperty(this, "code", {
            configurable: true,
            enumerable: true,
            value,
            writable: true
          });
        }
        toString() {
          return `${this.name} [${sym}]: ${this.message}`;
        }
      };
    }
    E(
      "ERR_BUFFER_OUT_OF_BOUNDS",
      function(name) {
        if (name) {
          return `${name} is outside of buffer bounds`;
        }
        return "Attempt to access memory outside buffer bounds";
      },
      RangeError
    );
    E(
      "ERR_INVALID_ARG_TYPE",
      function(name, actual) {
        return `The "${name}" argument must be of type number. Received type ${typeof actual}`;
      },
      TypeError
    );
    E(
      "ERR_OUT_OF_RANGE",
      function(str, range, input) {
        let msg = `The value of "${str}" is out of range.`;
        let received = input;
        if (Number.isInteger(input) && Math.abs(input) > 2 ** 32) {
          received = addNumericalSeparator(String(input));
        } else if (typeof input === "bigint") {
          received = String(input);
          if (input > BigInt(2) ** BigInt(32) || input < -(BigInt(2) ** BigInt(32))) {
            received = addNumericalSeparator(received);
          }
          received += "n";
        }
        msg += ` It must be ${range}. Received ${received}`;
        return msg;
      },
      RangeError
    );
    function addNumericalSeparator(val) {
      let res = "";
      let i = val.length;
      const start = val[0] === "-" ? 1 : 0;
      for (; i >= start + 4; i -= 3) {
        res = `_${val.slice(i - 3, i)}${res}`;
      }
      return `${val.slice(0, i)}${res}`;
    }
    function checkBounds(buf, offset, byteLength2) {
      validateNumber(offset, "offset");
      if (buf[offset] === void 0 || buf[offset + byteLength2] === void 0) {
        boundsError(offset, buf.length - (byteLength2 + 1));
      }
    }
    function checkIntBI(value, min, max, buf, offset, byteLength2) {
      if (value > max || value < min) {
        const n = typeof min === "bigint" ? "n" : "";
        let range;
        if (byteLength2 > 3) {
          if (min === 0 || min === BigInt(0)) {
            range = `>= 0${n} and < 2${n} ** ${(byteLength2 + 1) * 8}${n}`;
          } else {
            range = `>= -(2${n} ** ${(byteLength2 + 1) * 8 - 1}${n}) and < 2 ** ${(byteLength2 + 1) * 8 - 1}${n}`;
          }
        } else {
          range = `>= ${min}${n} and <= ${max}${n}`;
        }
        throw new errors.ERR_OUT_OF_RANGE("value", range, value);
      }
      checkBounds(buf, offset, byteLength2);
    }
    function validateNumber(value, name) {
      if (typeof value !== "number") {
        throw new errors.ERR_INVALID_ARG_TYPE(name, "number", value);
      }
    }
    function boundsError(value, length, type) {
      if (Math.floor(value) !== value) {
        validateNumber(value, type);
        throw new errors.ERR_OUT_OF_RANGE(type || "offset", "an integer", value);
      }
      if (length < 0) {
        throw new errors.ERR_BUFFER_OUT_OF_BOUNDS();
      }
      throw new errors.ERR_OUT_OF_RANGE(
        type || "offset",
        `>= ${type ? 1 : 0} and <= ${length}`,
        value
      );
    }
    var INVALID_BASE64_RE = /[^+/0-9A-Za-z-_]/g;
    function base64clean(str) {
      str = str.split("=")[0];
      str = str.trim().replace(INVALID_BASE64_RE, "");
      if (str.length < 2) return "";
      while (str.length % 4 !== 0) {
        str = str + "=";
      }
      return str;
    }
    function utf8ToBytes2(string, units) {
      units = units || Infinity;
      let codePoint;
      const length = string.length;
      let leadSurrogate = null;
      const bytes = [];
      for (let i = 0; i < length; ++i) {
        codePoint = string.charCodeAt(i);
        if (codePoint > 55295 && codePoint < 57344) {
          if (!leadSurrogate) {
            if (codePoint > 56319) {
              if ((units -= 3) > -1) bytes.push(239, 191, 189);
              continue;
            } else if (i + 1 === length) {
              if ((units -= 3) > -1) bytes.push(239, 191, 189);
              continue;
            }
            leadSurrogate = codePoint;
            continue;
          }
          if (codePoint < 56320) {
            if ((units -= 3) > -1) bytes.push(239, 191, 189);
            leadSurrogate = codePoint;
            continue;
          }
          codePoint = (leadSurrogate - 55296 << 10 | codePoint - 56320) + 65536;
        } else if (leadSurrogate) {
          if ((units -= 3) > -1) bytes.push(239, 191, 189);
        }
        leadSurrogate = null;
        if (codePoint < 128) {
          if ((units -= 1) < 0) break;
          bytes.push(codePoint);
        } else if (codePoint < 2048) {
          if ((units -= 2) < 0) break;
          bytes.push(
            codePoint >> 6 | 192,
            codePoint & 63 | 128
          );
        } else if (codePoint < 65536) {
          if ((units -= 3) < 0) break;
          bytes.push(
            codePoint >> 12 | 224,
            codePoint >> 6 & 63 | 128,
            codePoint & 63 | 128
          );
        } else if (codePoint < 1114112) {
          if ((units -= 4) < 0) break;
          bytes.push(
            codePoint >> 18 | 240,
            codePoint >> 12 & 63 | 128,
            codePoint >> 6 & 63 | 128,
            codePoint & 63 | 128
          );
        } else {
          throw new Error("Invalid code point");
        }
      }
      return bytes;
    }
    function asciiToBytes(str) {
      const byteArray = [];
      for (let i = 0; i < str.length; ++i) {
        byteArray.push(str.charCodeAt(i) & 255);
      }
      return byteArray;
    }
    function utf16leToBytes(str, units) {
      let c, hi, lo;
      const byteArray = [];
      for (let i = 0; i < str.length; ++i) {
        if ((units -= 2) < 0) break;
        c = str.charCodeAt(i);
        hi = c >> 8;
        lo = c % 256;
        byteArray.push(lo);
        byteArray.push(hi);
      }
      return byteArray;
    }
    function base64ToBytes(str) {
      return base64.toByteArray(base64clean(str));
    }
    function blitBuffer(src, dst, offset, length) {
      let i;
      for (i = 0; i < length; ++i) {
        if (i + offset >= dst.length || i >= src.length) break;
        dst[i + offset] = src[i];
      }
      return i;
    }
    function isInstance(obj, type) {
      return obj instanceof type || obj != null && obj.constructor != null && obj.constructor.name != null && obj.constructor.name === type.name;
    }
    function numberIsNaN(obj) {
      return obj !== obj;
    }
    var hexSliceLookupTable = (function() {
      const alphabet2 = "0123456789abcdef";
      const table = new Array(256);
      for (let i = 0; i < 16; ++i) {
        const i16 = i * 16;
        for (let j = 0; j < 16; ++j) {
          table[i16 + j] = alphabet2[i] + alphabet2[j];
        }
      }
      return table;
    })();
    function defineBigIntMethod(fn) {
      return typeof BigInt === "undefined" ? BufferBigIntNotDefined : fn;
    }
    function BufferBigIntNotDefined() {
      throw new Error("BigInt not supported");
    }
  }
});

// ../node_modules/@midnightntwrk/midnight-js-utils/dist/index.js
function assertIsHex(source, byteLen) {
  if (!source) {
    throw new InvalidArgumentError("Input string must have non-zero length.");
  }
  if (byteLen !== void 0 && byteLen <= 0) {
    throw new InvalidArgumentError("Expected byte length must be greater than zero.");
  }
  const parsedHex = parseHex(source);
  if (parsedHex.incompleteChars) {
    if (parsedHex.incompleteChars.length % 2 > 0) {
      throw new InvalidArgumentError(`The last byte of input string '${source}' is incomplete.`);
    }
    const invalidCharPos = parsedHex.byteChars.length + (parsedHex.hasPrefix ? 2 : 0);
    throw new InvalidArgumentError(`Invalid hex-digit '${source[invalidCharPos]}' found in input string at index ${invalidCharPos}.`);
  }
  if (!parsedHex.byteChars) {
    throw new InvalidArgumentError(`Input string '${source}' is not a valid hex-string.`);
  }
  if (byteLen) {
    const actualByteLen = parsedHex.byteChars.length / 2;
    if (byteLen !== actualByteLen) {
      throw new InvalidArgumentError(`Expected an input string with byte length of ${byteLen}, got ${actualByteLen}.`);
    }
  }
}
function assertIsContractAddress(contractAddress) {
  const CONTRACT_ADDRESS_BYTE_LENGTH = 32;
  assertIsHex(contractAddress, CONTRACT_ADDRESS_BYTE_LENGTH);
  const parsedHex = parseHex(contractAddress);
  if (parsedHex.hasPrefix) {
    throw new InvalidArgumentError(`Unexpected '0x' prefix in contract address '${contractAddress}'`);
  }
}
var import_buffer2, CONTRACTS_ERROR_CODES, UTILS_ERROR_CODES, USAGE3, ENVIRONMENT3, TRANSIENT2, REJECTED2, UNCERTAIN2, INTEGRITY3, INTERNAL3, CONTRACTS_ERROR_CATEGORIES, UTILS_ERROR_CATEGORIES, MIDNIGHT_JS_ERROR_CODES, MIDNIGHT_JS_ERROR_CATEGORY_BY_CODE, MIDNIGHT_JS_ERROR_CODE_SET, SOURCE_PACKAGES, PER_SOURCE_HINT, HEX_STRING_REGEXP, parseHex, MIN_PASSWORD_LENGTH, MIN_CHARACTER_CLASSES, MAX_CONSECUTIVE_REPEATED, MIN_SEQUENTIAL_LENGTH, PasswordValidationError, countCharacterClasses, hasRepeatedCharacters, hasSequentialPattern, validatePassword, SIGNING_KEY_HEX, SIGNING_KEY_KINDS, isValidSigningKey;
var init_dist3 = __esm({
  "../node_modules/@midnightntwrk/midnight-js-utils/dist/index.js"() {
    init_shim();
    init_errors();
    init_errors2();
    init_dist2();
    import_buffer2 = __toESM(require_buffer2(), 1);
    CONTRACTS_ERROR_CODES = Object.freeze({
      ERA_INVARIANT_VIOLATION: "MIDNIGHT_JS_C_ERA_INVARIANT_VIOLATION",
      ERA_MISMATCH: "MIDNIGHT_JS_C_ERA_MISMATCH",
      TX_FAILED: "MIDNIGHT_JS_C_TX_FAILED",
      NETWORK_VERSION_STATE_MISMATCH: "MIDNIGHT_JS_C_NETWORK_VERSION_STATE_MISMATCH",
      INDEXER_INCONSISTENCY: "MIDNIGHT_JS_C_INDEXER_INCONSISTENCY",
      PUBLIC_STATES_ERA_MISMATCH: "MIDNIGHT_JS_C_PUBLIC_STATES_ERA_MISMATCH",
      BLANK_VERIFIER_KEY_SLOT: "MIDNIGHT_JS_C_BLANK_VERIFIER_KEY_SLOT",
      VERIFIER_KEY_MISMATCH: "MIDNIGHT_JS_C_VERIFIER_KEY_MISMATCH",
      PROVIDER_FAILED: "MIDNIGHT_JS_C_PROVIDER_FAILED",
      FORK_CROSSED_DURING_OPERATION: "MIDNIGHT_JS_C_FORK_CROSSED_DURING_OPERATION",
      SUBMIT_REJECTION_UNDIAGNOSED: "MIDNIGHT_JS_C_SUBMIT_REJECTION_UNDIAGNOSED",
      LEDGER_PARAMETERS_UNSERVED: "MIDNIGHT_JS_C_LEDGER_PARAMETERS_UNSERVED",
      CONTRACT_TYPE_MISMATCH: "MIDNIGHT_JS_C_CONTRACT_TYPE_MISMATCH",
      INCOMPLETE_CALL_TX_PRIVATE_STATE_CONFIG: "MIDNIGHT_JS_C_INCOMPLETE_CALL_TX_PRIVATE_STATE_CONFIG",
      INCOMPLETE_DEPLOY_PRIVATE_STATE_CONFIG: "MIDNIGHT_JS_C_INCOMPLETE_DEPLOY_PRIVATE_STATE_CONFIG",
      INCOMPLETE_FIND_PRIVATE_STATE_CONFIG: "MIDNIGHT_JS_C_INCOMPLETE_FIND_PRIVATE_STATE_CONFIG",
      SCOPED_TRANSACTION_IDENTITY_MISMATCH: "MIDNIGHT_JS_C_SCOPED_TRANSACTION_IDENTITY_MISMATCH",
      LEDGER8_AMBIGUOUS_ENTRY_POINT: "MIDNIGHT_JS_C_LEDGER8_AMBIGUOUS_ENTRY_POINT",
      LEDGER8_SIGNING_KEY: "MIDNIGHT_JS_C_LEDGER8_SIGNING_KEY",
      LEDGER8_UNCONFIRMED: "MIDNIGHT_JS_C_LEDGER8_UNCONFIRMED",
      LEDGER8_NOT_STORED: "MIDNIGHT_JS_C_LEDGER8_NOT_STORED",
      LEDGER8_CALL_UNSUPPORTED: "MIDNIGHT_JS_C_LEDGER8_CALL_UNSUPPORTED",
      NETWORK_VERSION_READ_FAILED: "MIDNIGHT_JS_C_NETWORK_VERSION_READ_FAILED",
      ZSWAP_OUTPUT_UNRESOLVED: "MIDNIGHT_JS_C_ZSWAP_OUTPUT_UNRESOLVED",
      CONTRACT_NOT_FOUND: "MIDNIGHT_JS_C_CONTRACT_NOT_FOUND",
      PRIVATE_STATE_NOT_FOUND: "MIDNIGHT_JS_C_PRIVATE_STATE_NOT_FOUND",
      TX_NOT_WELL_FORMED: "MIDNIGHT_JS_C_TX_NOT_WELL_FORMED"
    });
    UTILS_ERROR_CODES = Object.freeze({
      TAG_PARSE_FAILED: "MIDNIGHT_JS_U_TAG_PARSE_FAILED",
      UNHANDLED_UNION_MEMBER: "MIDNIGHT_JS_U_UNHANDLED_UNION_MEMBER",
      ZK_ARTIFACT_INTEGRITY_FAILED: "MIDNIGHT_JS_U_ZK_ARTIFACT_INTEGRITY_FAILED",
      ZK_ARTIFACT_CONTRACT_INFO_INVALID: "MIDNIGHT_JS_U_ZK_ARTIFACT_CONTRACT_INFO_INVALID",
      PASSWORD_INVALID: "MIDNIGHT_JS_U_PASSWORD_INVALID",
      DESERIALIZATION_FAILED: "MIDNIGHT_JS_U_DESERIALIZATION_FAILED"
    });
    ({ USAGE: USAGE3, ENVIRONMENT: ENVIRONMENT3, TRANSIENT: TRANSIENT2, REJECTED: REJECTED2, UNCERTAIN: UNCERTAIN2, INTEGRITY: INTEGRITY3, INTERNAL: INTERNAL3 } = MIDNIGHT_JS_ERROR_CATEGORIES);
    CONTRACTS_ERROR_CATEGORIES = Object.freeze({
      [CONTRACTS_ERROR_CODES.ERA_INVARIANT_VIOLATION]: INTERNAL3,
      [CONTRACTS_ERROR_CODES.ERA_MISMATCH]: USAGE3,
      [CONTRACTS_ERROR_CODES.TX_FAILED]: REJECTED2,
      [CONTRACTS_ERROR_CODES.NETWORK_VERSION_STATE_MISMATCH]: TRANSIENT2,
      [CONTRACTS_ERROR_CODES.INDEXER_INCONSISTENCY]: INTEGRITY3,
      [CONTRACTS_ERROR_CODES.PUBLIC_STATES_ERA_MISMATCH]: INTEGRITY3,
      [CONTRACTS_ERROR_CODES.BLANK_VERIFIER_KEY_SLOT]: INTEGRITY3,
      [CONTRACTS_ERROR_CODES.VERIFIER_KEY_MISMATCH]: INTEGRITY3,
      [CONTRACTS_ERROR_CODES.PROVIDER_FAILED]: ENVIRONMENT3,
      [CONTRACTS_ERROR_CODES.FORK_CROSSED_DURING_OPERATION]: UNCERTAIN2,
      [CONTRACTS_ERROR_CODES.SUBMIT_REJECTION_UNDIAGNOSED]: UNCERTAIN2,
      [CONTRACTS_ERROR_CODES.LEDGER_PARAMETERS_UNSERVED]: ENVIRONMENT3,
      [CONTRACTS_ERROR_CODES.CONTRACT_TYPE_MISMATCH]: USAGE3,
      [CONTRACTS_ERROR_CODES.INCOMPLETE_CALL_TX_PRIVATE_STATE_CONFIG]: USAGE3,
      [CONTRACTS_ERROR_CODES.INCOMPLETE_DEPLOY_PRIVATE_STATE_CONFIG]: USAGE3,
      [CONTRACTS_ERROR_CODES.INCOMPLETE_FIND_PRIVATE_STATE_CONFIG]: USAGE3,
      [CONTRACTS_ERROR_CODES.SCOPED_TRANSACTION_IDENTITY_MISMATCH]: USAGE3,
      [CONTRACTS_ERROR_CODES.LEDGER8_AMBIGUOUS_ENTRY_POINT]: INTEGRITY3,
      [CONTRACTS_ERROR_CODES.LEDGER8_SIGNING_KEY]: USAGE3,
      [CONTRACTS_ERROR_CODES.LEDGER8_UNCONFIRMED]: UNCERTAIN2,
      [CONTRACTS_ERROR_CODES.LEDGER8_NOT_STORED]: ENVIRONMENT3,
      [CONTRACTS_ERROR_CODES.LEDGER8_CALL_UNSUPPORTED]: USAGE3,
      [CONTRACTS_ERROR_CODES.NETWORK_VERSION_READ_FAILED]: TRANSIENT2,
      [CONTRACTS_ERROR_CODES.ZSWAP_OUTPUT_UNRESOLVED]: USAGE3,
      [CONTRACTS_ERROR_CODES.CONTRACT_NOT_FOUND]: USAGE3,
      [CONTRACTS_ERROR_CODES.PRIVATE_STATE_NOT_FOUND]: USAGE3,
      [CONTRACTS_ERROR_CODES.TX_NOT_WELL_FORMED]: REJECTED2
    });
    UTILS_ERROR_CATEGORIES = Object.freeze({
      [UTILS_ERROR_CODES.TAG_PARSE_FAILED]: INTEGRITY3,
      [UTILS_ERROR_CODES.UNHANDLED_UNION_MEMBER]: INTERNAL3,
      [UTILS_ERROR_CODES.ZK_ARTIFACT_INTEGRITY_FAILED]: INTEGRITY3,
      [UTILS_ERROR_CODES.ZK_ARTIFACT_CONTRACT_INFO_INVALID]: INTEGRITY3,
      [UTILS_ERROR_CODES.PASSWORD_INVALID]: USAGE3,
      [UTILS_ERROR_CODES.DESERIALIZATION_FAILED]: INTEGRITY3
    });
    MIDNIGHT_JS_ERROR_CODES = Object.freeze([
      ...Object.values(COMMON_ERROR_CODES),
      ...Object.values(PROTOCOL_ERROR_CODES),
      ...Object.values(CONTRACTS_ERROR_CODES),
      ...Object.values(PROVIDER_ERROR_CODES),
      ...Object.values(UTILS_ERROR_CODES)
    ]);
    MIDNIGHT_JS_ERROR_CATEGORY_BY_CODE = Object.freeze({
      ...COMMON_ERROR_CATEGORIES,
      ...PROTOCOL_ERROR_CATEGORIES,
      ...CONTRACTS_ERROR_CATEGORIES,
      ...PROVIDER_ERROR_CATEGORIES,
      ...UTILS_ERROR_CATEGORIES
    });
    MIDNIGHT_JS_ERROR_CODE_SET = new Set(MIDNIGHT_JS_ERROR_CODES);
    SOURCE_PACKAGES = {
      ledger: "@midnight-ntwrk/ledger",
      compactRuntime: "@midnight-ntwrk/compact-runtime",
      onchainRuntime: "@midnight-ntwrk/onchain-runtime"
    };
    PER_SOURCE_HINT = {
      ledger: `Each ledger type has a structural version tag (e.g. "contract-state[v6]") embedded in the serialized payload. The dApp's installed ${SOURCE_PACKAGES.ledger}-vN binding expects a specific tag; the data source produced a different one. Resolve by aligning the version on either end.`,
      "compact-runtime": `${SOURCE_PACKAGES.compactRuntime} depends on ${SOURCE_PACKAGES.onchainRuntime}-vN \u2014 version drift in either propagates here. Verify the compactc compiler version used to build the contract matches the runtime your dApp uses.`,
      "onchain-runtime": `Confirm ${SOURCE_PACKAGES.onchainRuntime}-vN installed in your dApp matches the contract operations runtime in the target network. Structural tags (e.g. "state-value[vN]") may diverge from the npm major-version suffix.`
    };
    HEX_STRING_REGEXP = /^(?<prefix>(0x)?)(?<byteChars>([0-9A-Fa-f]{2})*)(?<incompleteChars>.*)$/;
    parseHex = (source) => {
      const groups = HEX_STRING_REGEXP.exec(source)?.groups;
      return {
        hasPrefix: groups.prefix === "0x",
        byteChars: groups.byteChars,
        incompleteChars: groups.incompleteChars
      };
    };
    MIN_PASSWORD_LENGTH = 16;
    MIN_CHARACTER_CLASSES = 3;
    MAX_CONSECUTIVE_REPEATED = 3;
    MIN_SEQUENTIAL_LENGTH = 4;
    PasswordValidationError = class extends MidnightJsError {
      reason;
      code = UTILS_ERROR_CODES.PASSWORD_INVALID;
      category = UTILS_ERROR_CATEGORIES[UTILS_ERROR_CODES.PASSWORD_INVALID];
      constructor(message, reason) {
        super(message);
        this.reason = reason;
        this.name = "PasswordValidationError";
      }
    };
    countCharacterClasses = (password) => {
      let count = 0;
      if (/[a-z]/.test(password))
        count++;
      if (/[A-Z]/.test(password))
        count++;
      if (/[0-9]/.test(password))
        count++;
      if (/[^a-zA-Z0-9]/.test(password))
        count++;
      return count;
    };
    hasRepeatedCharacters = (password) => {
      let consecutiveCount = 1;
      for (let i = 1; i < password.length; i++) {
        if (password[i] === password[i - 1]) {
          consecutiveCount++;
          if (consecutiveCount > MAX_CONSECUTIVE_REPEATED) {
            return true;
          }
        } else {
          consecutiveCount = 1;
        }
      }
      return false;
    };
    hasSequentialPattern = (password) => {
      const lowerPassword = password.toLowerCase();
      for (let i = 0; i <= lowerPassword.length - MIN_SEQUENTIAL_LENGTH; i++) {
        let ascendingCount = 1;
        let descendingCount = 1;
        for (let j = 1; j < MIN_SEQUENTIAL_LENGTH; j++) {
          const currentCode = lowerPassword.charCodeAt(i + j);
          const prevCode = lowerPassword.charCodeAt(i + j - 1);
          if (currentCode === prevCode + 1) {
            ascendingCount++;
          } else {
            ascendingCount = 1;
          }
          if (currentCode === prevCode - 1) {
            descendingCount++;
          } else {
            descendingCount = 1;
          }
          if (ascendingCount >= MIN_SEQUENTIAL_LENGTH || descendingCount >= MIN_SEQUENTIAL_LENGTH) {
            return true;
          }
        }
      }
      return false;
    };
    validatePassword = (password) => {
      if (!password) {
        throw new PasswordValidationError("Password is required for private state encryption.\nPlease provide a password via privateStoragePasswordProvider in the configuration.", "missing");
      }
      if (password.length < MIN_PASSWORD_LENGTH) {
        throw new PasswordValidationError(`Password is shorter than ${MIN_PASSWORD_LENGTH} characters`, "too_short");
      }
      if (hasRepeatedCharacters(password)) {
        throw new PasswordValidationError(`Password contains too many repeated characters (more than ${MAX_CONSECUTIVE_REPEATED} identical in a row)`, "repeated_characters");
      }
      const characterClasses = countCharacterClasses(password);
      if (characterClasses < MIN_CHARACTER_CLASSES) {
        throw new PasswordValidationError(`Password must contain at least ${MIN_CHARACTER_CLASSES} of: uppercase letters, lowercase letters, digits, special characters. Found: ${characterClasses}`, "insufficient_classes");
      }
      if (hasSequentialPattern(password)) {
        throw new PasswordValidationError("Password contains sequential patterns (e.g., '1234', 'abcd'). Use a more random password", "sequential_pattern");
      }
    };
    SIGNING_KEY_HEX = /^[0-9a-fA-F]{64}$/;
    SIGNING_KEY_KINDS = ["schnorr", "ecdsa"];
    isValidSigningKey = (value) => {
      if (typeof value !== "object" || value === null) {
        return false;
      }
      const candidate = value;
      return typeof candidate.tag === "string" && SIGNING_KEY_KINDS.includes(candidate.tag) && typeof candidate.value === "string" && SIGNING_KEY_HEX.test(candidate.value);
    };
  }
});

// ../node_modules/level-supports/index.js
var require_level_supports = __commonJS({
  "../node_modules/level-supports/index.js"(exports) {
    "use strict";
    init_shim();
    exports.supports = function supports(...manifests) {
      const manifest = manifests.reduce((acc, m) => Object.assign(acc, m), {});
      const implicitSnapshots = manifest.implicitSnapshots || manifest.snapshots || false;
      const explicitSnapshots = manifest.explicitSnapshots || false;
      return Object.assign(manifest, {
        implicitSnapshots,
        explicitSnapshots,
        snapshots: implicitSnapshots,
        has: manifest.has || false,
        permanence: manifest.permanence || false,
        seek: manifest.seek || false,
        createIfMissing: manifest.createIfMissing || false,
        errorIfExists: manifest.errorIfExists || false,
        deferredOpen: manifest.deferredOpen || false,
        streams: manifest.streams || false,
        encodings: Object.assign({}, manifest.encodings),
        events: Object.assign({}, manifest.events),
        additionalMethods: Object.assign({}, manifest.additionalMethods),
        signals: Object.assign({}, manifest.signals)
      });
    };
  }
});

// ../node_modules/module-error/index.js
var require_module_error = __commonJS({
  "../node_modules/module-error/index.js"(exports, module2) {
    "use strict";
    init_shim();
    module2.exports = class ModuleError extends Error {
      /**
       * @param {string} message Error message
       * @param {{ code?: string, cause?: Error, expected?: boolean, transient?: boolean }} [options]
       */
      constructor(message, options) {
        super(message || "");
        if (typeof options === "object" && options !== null) {
          if (options.code) this.code = String(options.code);
          if (options.expected) this.expected = true;
          if (options.transient) this.transient = true;
          if (options.cause) this.cause = options.cause;
        }
        if (Error.captureStackTrace) {
          Error.captureStackTrace(this, this.constructor);
        }
      }
    };
  }
});

// ../node_modules/level-transcoder/lib/text-endec.js
var require_text_endec = __commonJS({
  "../node_modules/level-transcoder/lib/text-endec.js"(exports, module2) {
    "use strict";
    init_shim();
    var lazy = null;
    module2.exports = function() {
      if (lazy === null) {
        lazy = {
          textEncoder: new TextEncoder(),
          textDecoder: new TextDecoder()
        };
      }
      return lazy;
    };
  }
});

// ../node_modules/level-transcoder/lib/encoding.js
var require_encoding = __commonJS({
  "../node_modules/level-transcoder/lib/encoding.js"(exports) {
    "use strict";
    init_shim();
    var ModuleError = require_module_error();
    var formats = /* @__PURE__ */ new Set(["buffer", "view", "utf8"]);
    var Encoding = class {
      /**
       * @param {IEncoding<TIn,TFormat,TOut>} options
       */
      constructor(options) {
        this.encode = options.encode || this.encode;
        this.decode = options.decode || this.decode;
        this.name = options.name || this.name;
        this.format = options.format || this.format;
        if (typeof this.encode !== "function") {
          throw new TypeError("The 'encode' property must be a function");
        }
        if (typeof this.decode !== "function") {
          throw new TypeError("The 'decode' property must be a function");
        }
        this.encode = this.encode.bind(this);
        this.decode = this.decode.bind(this);
        if (typeof this.name !== "string" || this.name === "") {
          throw new TypeError("The 'name' property must be a string");
        }
        if (typeof this.format !== "string" || !formats.has(this.format)) {
          throw new TypeError("The 'format' property must be one of 'buffer', 'view', 'utf8'");
        }
        if (options.createViewTranscoder) {
          this.createViewTranscoder = options.createViewTranscoder;
        }
        if (options.createBufferTranscoder) {
          this.createBufferTranscoder = options.createBufferTranscoder;
        }
        if (options.createUTF8Transcoder) {
          this.createUTF8Transcoder = options.createUTF8Transcoder;
        }
      }
      get commonName() {
        return (
          /** @type {string} */
          this.name.split("+")[0]
        );
      }
      /** @return {BufferFormat<TIn,TOut>} */
      createBufferTranscoder() {
        throw new ModuleError(`Encoding '${this.name}' cannot be transcoded to 'buffer'`, {
          code: "LEVEL_ENCODING_NOT_SUPPORTED"
        });
      }
      /** @return {ViewFormat<TIn,TOut>} */
      createViewTranscoder() {
        throw new ModuleError(`Encoding '${this.name}' cannot be transcoded to 'view'`, {
          code: "LEVEL_ENCODING_NOT_SUPPORTED"
        });
      }
      /** @return {UTF8Format<TIn,TOut>} */
      createUTF8Transcoder() {
        throw new ModuleError(`Encoding '${this.name}' cannot be transcoded to 'utf8'`, {
          code: "LEVEL_ENCODING_NOT_SUPPORTED"
        });
      }
    };
    exports.Encoding = Encoding;
  }
});

// ../node_modules/level-transcoder/lib/formats.js
var require_formats = __commonJS({
  "../node_modules/level-transcoder/lib/formats.js"(exports) {
    "use strict";
    init_shim();
    var { Buffer: Buffer5 } = require_buffer2() || {};
    var { Encoding } = require_encoding();
    var textEndec = require_text_endec();
    var BufferFormat = class extends Encoding {
      /**
       * @param {Omit<IEncoding<TIn, Buffer, TOut>, 'format'>} options
       */
      constructor(options) {
        super({ ...options, format: "buffer" });
      }
      /** @override */
      createViewTranscoder() {
        return new ViewFormat({
          encode: this.encode,
          // Buffer is a view (UInt8Array)
          decode: (data) => this.decode(
            Buffer5.from(data.buffer, data.byteOffset, data.byteLength)
          ),
          name: `${this.name}+view`
        });
      }
      /** @override */
      createBufferTranscoder() {
        return this;
      }
    };
    var ViewFormat = class extends Encoding {
      /**
       * @param {Omit<IEncoding<TIn, Uint8Array, TOut>, 'format'>} options
       */
      constructor(options) {
        super({ ...options, format: "view" });
      }
      /** @override */
      createBufferTranscoder() {
        return new BufferFormat({
          encode: (data) => {
            const view = this.encode(data);
            return Buffer5.from(view.buffer, view.byteOffset, view.byteLength);
          },
          decode: this.decode,
          // Buffer is a view (UInt8Array)
          name: `${this.name}+buffer`
        });
      }
      /** @override */
      createViewTranscoder() {
        return this;
      }
    };
    var UTF8Format = class extends Encoding {
      /**
       * @param {Omit<IEncoding<TIn, string, TOut>, 'format'>} options
       */
      constructor(options) {
        super({ ...options, format: "utf8" });
      }
      /** @override */
      createBufferTranscoder() {
        return new BufferFormat({
          encode: (data) => Buffer5.from(this.encode(data), "utf8"),
          decode: (data) => this.decode(data.toString("utf8")),
          name: `${this.name}+buffer`
        });
      }
      /** @override */
      createViewTranscoder() {
        const { textEncoder, textDecoder } = textEndec();
        return new ViewFormat({
          encode: (data) => textEncoder.encode(this.encode(data)),
          decode: (data) => this.decode(textDecoder.decode(data)),
          name: `${this.name}+view`
        });
      }
      /** @override */
      createUTF8Transcoder() {
        return this;
      }
    };
    exports.BufferFormat = BufferFormat;
    exports.ViewFormat = ViewFormat;
    exports.UTF8Format = UTF8Format;
  }
});

// ../node_modules/level-transcoder/lib/encodings.js
var require_encodings = __commonJS({
  "../node_modules/level-transcoder/lib/encodings.js"(exports) {
    "use strict";
    init_shim();
    var { Buffer: Buffer5 } = require_buffer2() || { Buffer: { isBuffer: () => false } };
    var { textEncoder, textDecoder } = require_text_endec()();
    var { BufferFormat, ViewFormat, UTF8Format } = require_formats();
    var identity = (v) => v;
    exports.utf8 = new UTF8Format({
      encode: function(data) {
        return Buffer5.isBuffer(data) ? data.toString("utf8") : ArrayBuffer.isView(data) ? textDecoder.decode(data) : String(data);
      },
      decode: identity,
      name: "utf8",
      createViewTranscoder() {
        return new ViewFormat({
          encode: function(data) {
            return ArrayBuffer.isView(data) ? data : textEncoder.encode(data);
          },
          decode: function(data) {
            return textDecoder.decode(data);
          },
          name: `${this.name}+view`
        });
      },
      createBufferTranscoder() {
        return new BufferFormat({
          encode: function(data) {
            return Buffer5.isBuffer(data) ? data : ArrayBuffer.isView(data) ? Buffer5.from(data.buffer, data.byteOffset, data.byteLength) : Buffer5.from(String(data), "utf8");
          },
          decode: function(data) {
            return data.toString("utf8");
          },
          name: `${this.name}+buffer`
        });
      }
    });
    exports.json = new UTF8Format({
      encode: JSON.stringify,
      decode: JSON.parse,
      name: "json"
    });
    exports.buffer = new BufferFormat({
      encode: function(data) {
        return Buffer5.isBuffer(data) ? data : ArrayBuffer.isView(data) ? Buffer5.from(data.buffer, data.byteOffset, data.byteLength) : Buffer5.from(String(data), "utf8");
      },
      decode: identity,
      name: "buffer",
      createViewTranscoder() {
        return new ViewFormat({
          encode: function(data) {
            return ArrayBuffer.isView(data) ? data : Buffer5.from(String(data), "utf8");
          },
          decode: function(data) {
            return Buffer5.from(data.buffer, data.byteOffset, data.byteLength);
          },
          name: `${this.name}+view`
        });
      }
    });
    exports.view = new ViewFormat({
      encode: function(data) {
        return ArrayBuffer.isView(data) ? data : textEncoder.encode(data);
      },
      decode: identity,
      name: "view",
      createBufferTranscoder() {
        return new BufferFormat({
          encode: function(data) {
            return Buffer5.isBuffer(data) ? data : ArrayBuffer.isView(data) ? Buffer5.from(data.buffer, data.byteOffset, data.byteLength) : Buffer5.from(String(data), "utf8");
          },
          decode: identity,
          name: `${this.name}+buffer`
        });
      }
    });
    exports.hex = new BufferFormat({
      encode: function(data) {
        return Buffer5.isBuffer(data) ? data : Buffer5.from(String(data), "hex");
      },
      decode: function(buffer) {
        return buffer.toString("hex");
      },
      name: "hex"
    });
    exports.base64 = new BufferFormat({
      encode: function(data) {
        return Buffer5.isBuffer(data) ? data : Buffer5.from(String(data), "base64");
      },
      decode: function(buffer) {
        return buffer.toString("base64");
      },
      name: "base64"
    });
  }
});

// ../node_modules/level-transcoder/index.js
var require_level_transcoder = __commonJS({
  "../node_modules/level-transcoder/index.js"(exports) {
    "use strict";
    init_shim();
    var ModuleError = require_module_error();
    var encodings = require_encodings();
    var { Encoding } = require_encoding();
    var { BufferFormat, ViewFormat, UTF8Format } = require_formats();
    var kFormats = /* @__PURE__ */ Symbol("formats");
    var kEncodings = /* @__PURE__ */ Symbol("encodings");
    var validFormats = /* @__PURE__ */ new Set(["buffer", "view", "utf8"]);
    var Transcoder = class {
      /**
       * @param {Array<'buffer'|'view'|'utf8'>} formats
       */
      constructor(formats) {
        if (!Array.isArray(formats)) {
          throw new TypeError("The first argument 'formats' must be an array");
        } else if (!formats.every((f) => validFormats.has(f))) {
          throw new TypeError("Format must be one of 'buffer', 'view', 'utf8'");
        }
        this[kEncodings] = /* @__PURE__ */ new Map();
        this[kFormats] = new Set(formats);
        for (const k in encodings) {
          try {
            this.encoding(k);
          } catch (err) {
            if (err.code !== "LEVEL_ENCODING_NOT_SUPPORTED") throw err;
          }
        }
      }
      /**
       * @returns {Array<Encoding<any,T,any>>}
       */
      encodings() {
        return Array.from(new Set(this[kEncodings].values()));
      }
      /**
       * @param {string|MixedEncoding<any, any, any>} encoding
       * @returns {Encoding<any, T, any>}
       */
      encoding(encoding) {
        let resolved = this[kEncodings].get(encoding);
        if (resolved === void 0) {
          if (typeof encoding === "string" && encoding !== "") {
            resolved = lookup[encoding];
            if (!resolved) {
              throw new ModuleError(`Encoding '${encoding}' is not found`, {
                code: "LEVEL_ENCODING_NOT_FOUND"
              });
            }
          } else if (typeof encoding !== "object" || encoding === null) {
            throw new TypeError("First argument 'encoding' must be a string or object");
          } else {
            resolved = from(encoding);
          }
          const { name, format } = resolved;
          if (!this[kFormats].has(format)) {
            if (this[kFormats].has("view")) {
              resolved = resolved.createViewTranscoder();
            } else if (this[kFormats].has("buffer")) {
              resolved = resolved.createBufferTranscoder();
            } else if (this[kFormats].has("utf8")) {
              resolved = resolved.createUTF8Transcoder();
            } else {
              throw new ModuleError(`Encoding '${name}' cannot be transcoded`, {
                code: "LEVEL_ENCODING_NOT_SUPPORTED"
              });
            }
          }
          for (const k of [encoding, name, resolved.name, resolved.commonName]) {
            this[kEncodings].set(k, resolved);
          }
        }
        return resolved;
      }
    };
    exports.Transcoder = Transcoder;
    function from(options) {
      if (options instanceof Encoding) {
        return options;
      }
      const maybeType = "type" in options && typeof options.type === "string" ? options.type : void 0;
      const name = options.name || maybeType || `anonymous-${anonymousCount++}`;
      switch (detectFormat(options)) {
        case "view":
          return new ViewFormat({ ...options, name });
        case "utf8":
          return new UTF8Format({ ...options, name });
        case "buffer":
          return new BufferFormat({ ...options, name });
        default: {
          throw new TypeError("Format must be one of 'buffer', 'view', 'utf8'");
        }
      }
    }
    function detectFormat(options) {
      if ("format" in options && options.format !== void 0) {
        return options.format;
      } else if ("buffer" in options && typeof options.buffer === "boolean") {
        return options.buffer ? "buffer" : "utf8";
      } else if ("code" in options && Number.isInteger(options.code)) {
        return "view";
      } else {
        return "buffer";
      }
    }
    var aliases = {
      binary: encodings.buffer,
      "utf-8": encodings.utf8
    };
    var lookup = {
      ...encodings,
      ...aliases
    };
    var anonymousCount = 0;
  }
});

// node_modules/events/events.js
var require_events = __commonJS({
  "node_modules/events/events.js"(exports, module2) {
    "use strict";
    init_shim();
    var R = typeof Reflect === "object" ? Reflect : null;
    var ReflectApply = R && typeof R.apply === "function" ? R.apply : function ReflectApply2(target, receiver, args) {
      return Function.prototype.apply.call(target, receiver, args);
    };
    var ReflectOwnKeys;
    if (R && typeof R.ownKeys === "function") {
      ReflectOwnKeys = R.ownKeys;
    } else if (Object.getOwnPropertySymbols) {
      ReflectOwnKeys = function ReflectOwnKeys2(target) {
        return Object.getOwnPropertyNames(target).concat(Object.getOwnPropertySymbols(target));
      };
    } else {
      ReflectOwnKeys = function ReflectOwnKeys2(target) {
        return Object.getOwnPropertyNames(target);
      };
    }
    function ProcessEmitWarning(warning) {
      if (console && console.warn) console.warn(warning);
    }
    var NumberIsNaN = Number.isNaN || function NumberIsNaN2(value) {
      return value !== value;
    };
    function EventEmitter() {
      EventEmitter.init.call(this);
    }
    module2.exports = EventEmitter;
    module2.exports.once = once;
    EventEmitter.EventEmitter = EventEmitter;
    EventEmitter.prototype._events = void 0;
    EventEmitter.prototype._eventsCount = 0;
    EventEmitter.prototype._maxListeners = void 0;
    var defaultMaxListeners = 10;
    function checkListener(listener) {
      if (typeof listener !== "function") {
        throw new TypeError('The "listener" argument must be of type Function. Received type ' + typeof listener);
      }
    }
    Object.defineProperty(EventEmitter, "defaultMaxListeners", {
      enumerable: true,
      get: function() {
        return defaultMaxListeners;
      },
      set: function(arg) {
        if (typeof arg !== "number" || arg < 0 || NumberIsNaN(arg)) {
          throw new RangeError('The value of "defaultMaxListeners" is out of range. It must be a non-negative number. Received ' + arg + ".");
        }
        defaultMaxListeners = arg;
      }
    });
    EventEmitter.init = function() {
      if (this._events === void 0 || this._events === Object.getPrototypeOf(this)._events) {
        this._events = /* @__PURE__ */ Object.create(null);
        this._eventsCount = 0;
      }
      this._maxListeners = this._maxListeners || void 0;
    };
    EventEmitter.prototype.setMaxListeners = function setMaxListeners(n) {
      if (typeof n !== "number" || n < 0 || NumberIsNaN(n)) {
        throw new RangeError('The value of "n" is out of range. It must be a non-negative number. Received ' + n + ".");
      }
      this._maxListeners = n;
      return this;
    };
    function _getMaxListeners(that) {
      if (that._maxListeners === void 0)
        return EventEmitter.defaultMaxListeners;
      return that._maxListeners;
    }
    EventEmitter.prototype.getMaxListeners = function getMaxListeners() {
      return _getMaxListeners(this);
    };
    EventEmitter.prototype.emit = function emit(type) {
      var args = [];
      for (var i = 1; i < arguments.length; i++) args.push(arguments[i]);
      var doError = type === "error";
      var events = this._events;
      if (events !== void 0)
        doError = doError && events.error === void 0;
      else if (!doError)
        return false;
      if (doError) {
        var er;
        if (args.length > 0)
          er = args[0];
        if (er instanceof Error) {
          throw er;
        }
        var err = new Error("Unhandled error." + (er ? " (" + er.message + ")" : ""));
        err.context = er;
        throw err;
      }
      var handler = events[type];
      if (handler === void 0)
        return false;
      if (typeof handler === "function") {
        ReflectApply(handler, this, args);
      } else {
        var len = handler.length;
        var listeners = arrayClone(handler, len);
        for (var i = 0; i < len; ++i)
          ReflectApply(listeners[i], this, args);
      }
      return true;
    };
    function _addListener(target, type, listener, prepend) {
      var m;
      var events;
      var existing;
      checkListener(listener);
      events = target._events;
      if (events === void 0) {
        events = target._events = /* @__PURE__ */ Object.create(null);
        target._eventsCount = 0;
      } else {
        if (events.newListener !== void 0) {
          target.emit(
            "newListener",
            type,
            listener.listener ? listener.listener : listener
          );
          events = target._events;
        }
        existing = events[type];
      }
      if (existing === void 0) {
        existing = events[type] = listener;
        ++target._eventsCount;
      } else {
        if (typeof existing === "function") {
          existing = events[type] = prepend ? [listener, existing] : [existing, listener];
        } else if (prepend) {
          existing.unshift(listener);
        } else {
          existing.push(listener);
        }
        m = _getMaxListeners(target);
        if (m > 0 && existing.length > m && !existing.warned) {
          existing.warned = true;
          var w = new Error("Possible EventEmitter memory leak detected. " + existing.length + " " + String(type) + " listeners added. Use emitter.setMaxListeners() to increase limit");
          w.name = "MaxListenersExceededWarning";
          w.emitter = target;
          w.type = type;
          w.count = existing.length;
          ProcessEmitWarning(w);
        }
      }
      return target;
    }
    EventEmitter.prototype.addListener = function addListener(type, listener) {
      return _addListener(this, type, listener, false);
    };
    EventEmitter.prototype.on = EventEmitter.prototype.addListener;
    EventEmitter.prototype.prependListener = function prependListener(type, listener) {
      return _addListener(this, type, listener, true);
    };
    function onceWrapper() {
      if (!this.fired) {
        this.target.removeListener(this.type, this.wrapFn);
        this.fired = true;
        if (arguments.length === 0)
          return this.listener.call(this.target);
        return this.listener.apply(this.target, arguments);
      }
    }
    function _onceWrap(target, type, listener) {
      var state = { fired: false, wrapFn: void 0, target, type, listener };
      var wrapped = onceWrapper.bind(state);
      wrapped.listener = listener;
      state.wrapFn = wrapped;
      return wrapped;
    }
    EventEmitter.prototype.once = function once2(type, listener) {
      checkListener(listener);
      this.on(type, _onceWrap(this, type, listener));
      return this;
    };
    EventEmitter.prototype.prependOnceListener = function prependOnceListener(type, listener) {
      checkListener(listener);
      this.prependListener(type, _onceWrap(this, type, listener));
      return this;
    };
    EventEmitter.prototype.removeListener = function removeListener(type, listener) {
      var list, events, position, i, originalListener;
      checkListener(listener);
      events = this._events;
      if (events === void 0)
        return this;
      list = events[type];
      if (list === void 0)
        return this;
      if (list === listener || list.listener === listener) {
        if (--this._eventsCount === 0)
          this._events = /* @__PURE__ */ Object.create(null);
        else {
          delete events[type];
          if (events.removeListener)
            this.emit("removeListener", type, list.listener || listener);
        }
      } else if (typeof list !== "function") {
        position = -1;
        for (i = list.length - 1; i >= 0; i--) {
          if (list[i] === listener || list[i].listener === listener) {
            originalListener = list[i].listener;
            position = i;
            break;
          }
        }
        if (position < 0)
          return this;
        if (position === 0)
          list.shift();
        else {
          spliceOne(list, position);
        }
        if (list.length === 1)
          events[type] = list[0];
        if (events.removeListener !== void 0)
          this.emit("removeListener", type, originalListener || listener);
      }
      return this;
    };
    EventEmitter.prototype.off = EventEmitter.prototype.removeListener;
    EventEmitter.prototype.removeAllListeners = function removeAllListeners(type) {
      var listeners, events, i;
      events = this._events;
      if (events === void 0)
        return this;
      if (events.removeListener === void 0) {
        if (arguments.length === 0) {
          this._events = /* @__PURE__ */ Object.create(null);
          this._eventsCount = 0;
        } else if (events[type] !== void 0) {
          if (--this._eventsCount === 0)
            this._events = /* @__PURE__ */ Object.create(null);
          else
            delete events[type];
        }
        return this;
      }
      if (arguments.length === 0) {
        var keys = Object.keys(events);
        var key;
        for (i = 0; i < keys.length; ++i) {
          key = keys[i];
          if (key === "removeListener") continue;
          this.removeAllListeners(key);
        }
        this.removeAllListeners("removeListener");
        this._events = /* @__PURE__ */ Object.create(null);
        this._eventsCount = 0;
        return this;
      }
      listeners = events[type];
      if (typeof listeners === "function") {
        this.removeListener(type, listeners);
      } else if (listeners !== void 0) {
        for (i = listeners.length - 1; i >= 0; i--) {
          this.removeListener(type, listeners[i]);
        }
      }
      return this;
    };
    function _listeners(target, type, unwrap) {
      var events = target._events;
      if (events === void 0)
        return [];
      var evlistener = events[type];
      if (evlistener === void 0)
        return [];
      if (typeof evlistener === "function")
        return unwrap ? [evlistener.listener || evlistener] : [evlistener];
      return unwrap ? unwrapListeners(evlistener) : arrayClone(evlistener, evlistener.length);
    }
    EventEmitter.prototype.listeners = function listeners(type) {
      return _listeners(this, type, true);
    };
    EventEmitter.prototype.rawListeners = function rawListeners(type) {
      return _listeners(this, type, false);
    };
    EventEmitter.listenerCount = function(emitter, type) {
      if (typeof emitter.listenerCount === "function") {
        return emitter.listenerCount(type);
      } else {
        return listenerCount.call(emitter, type);
      }
    };
    EventEmitter.prototype.listenerCount = listenerCount;
    function listenerCount(type) {
      var events = this._events;
      if (events !== void 0) {
        var evlistener = events[type];
        if (typeof evlistener === "function") {
          return 1;
        } else if (evlistener !== void 0) {
          return evlistener.length;
        }
      }
      return 0;
    }
    EventEmitter.prototype.eventNames = function eventNames() {
      return this._eventsCount > 0 ? ReflectOwnKeys(this._events) : [];
    };
    function arrayClone(arr, n) {
      var copy2 = new Array(n);
      for (var i = 0; i < n; ++i)
        copy2[i] = arr[i];
      return copy2;
    }
    function spliceOne(list, index) {
      for (; index + 1 < list.length; index++)
        list[index] = list[index + 1];
      list.pop();
    }
    function unwrapListeners(arr) {
      var ret = new Array(arr.length);
      for (var i = 0; i < ret.length; ++i) {
        ret[i] = arr[i].listener || arr[i];
      }
      return ret;
    }
    function once(emitter, name) {
      return new Promise(function(resolve, reject) {
        function errorListener(err) {
          emitter.removeListener(name, resolver);
          reject(err);
        }
        function resolver() {
          if (typeof emitter.removeListener === "function") {
            emitter.removeListener("error", errorListener);
          }
          resolve([].slice.call(arguments));
        }
        ;
        eventTargetAgnosticAddListener(emitter, name, resolver, { once: true });
        if (name !== "error") {
          addErrorHandlerIfEventEmitter(emitter, errorListener, { once: true });
        }
      });
    }
    function addErrorHandlerIfEventEmitter(emitter, handler, flags) {
      if (typeof emitter.on === "function") {
        eventTargetAgnosticAddListener(emitter, "error", handler, flags);
      }
    }
    function eventTargetAgnosticAddListener(emitter, name, listener, flags) {
      if (typeof emitter.on === "function") {
        if (flags.once) {
          emitter.once(name, listener);
        } else {
          emitter.on(name, listener);
        }
      } else if (typeof emitter.addEventListener === "function") {
        emitter.addEventListener(name, function wrapListener(arg) {
          if (flags.once) {
            emitter.removeEventListener(name, wrapListener);
          }
          listener(arg);
        });
      } else {
        throw new TypeError('The "emitter" argument must be of type EventEmitter. Received type ' + typeof emitter);
      }
    }
  }
});

// ../node_modules/maybe-combine-errors/index.js
var require_maybe_combine_errors = __commonJS({
  "../node_modules/maybe-combine-errors/index.js"(exports, module2) {
    "use strict";
    init_shim();
    var kErrors = /* @__PURE__ */ Symbol("kErrors");
    module2.exports = function(errors) {
      errors = errors.filter(defined);
      if (errors.length === 0) return;
      if (errors.length === 1) return errors[0];
      return new CombinedError(errors);
    };
    var CombinedError = class extends Error {
      constructor(errors) {
        const unique = new Set(errors.map(getMessage).filter(Boolean));
        const message = Array.from(unique).join("; ");
        super(message);
        value(this, "name", "CombinedError");
        value(this, kErrors, errors);
        getter(this, "stack", () => errors.map(getStack).join("\n\n"));
        getter(this, "transient", () => errors.length > 0 && errors.every(transient));
        getter(this, "expected", () => errors.length > 0 && errors.every(expected));
      }
      [Symbol.iterator]() {
        return this[kErrors][Symbol.iterator]();
      }
    };
    function value(obj, prop, value2) {
      Object.defineProperty(obj, prop, { value: value2 });
    }
    function getter(obj, prop, get) {
      Object.defineProperty(obj, prop, { get });
    }
    function defined(err) {
      return err != null;
    }
    function getMessage(err) {
      return err.message;
    }
    function getStack(err) {
      return err.stack;
    }
    function transient(err) {
      return err.transient === true;
    }
    function expected(err) {
      return err.expected === true;
    }
  }
});

// ../node_modules/abstract-level/lib/common.js
var require_common = __commonJS({
  "../node_modules/abstract-level/lib/common.js"(exports) {
    "use strict";
    init_shim();
    var ModuleError = require_module_error();
    var deprecations = /* @__PURE__ */ new Set();
    exports.getOptions = function(options, def) {
      if (typeof options === "object" && options !== null) {
        return options;
      }
      if (def !== void 0) {
        return def;
      }
      return {};
    };
    exports.emptyOptions = Object.freeze({});
    exports.noop = function() {
    };
    exports.resolvedPromise = Promise.resolve();
    exports.deprecate = function(message) {
      if (!deprecations.has(message)) {
        deprecations.add(message);
        const c = globalThis.console;
        if (typeof c !== "undefined" && typeof c.warn === "function") {
          c.warn(new ModuleError(message, { code: "LEVEL_LEGACY" }));
        }
      }
    };
  }
});

// ../node_modules/abstract-level/lib/errors.js
var require_errors = __commonJS({
  "../node_modules/abstract-level/lib/errors.js"(exports) {
    "use strict";
    init_shim();
    var ModuleError = require_module_error();
    var AbortError = class extends ModuleError {
      constructor(cause) {
        super("Operation has been aborted", {
          code: "LEVEL_ABORTED",
          cause
        });
      }
      // Set name to AbortError for web compatibility. See:
      // https://dom.spec.whatwg.org/#aborting-ongoing-activities
      // https://github.com/nodejs/node/pull/35911#discussion_r515779306
      get name() {
        return "AbortError";
      }
    };
    exports.AbortError = AbortError;
  }
});

// ../node_modules/abstract-level/abstract-iterator.js
var require_abstract_iterator = __commonJS({
  "../node_modules/abstract-level/abstract-iterator.js"(exports) {
    "use strict";
    init_shim();
    var ModuleError = require_module_error();
    var combineErrors = require_maybe_combine_errors();
    var { getOptions, emptyOptions, noop } = require_common();
    var { AbortError } = require_errors();
    var kDecodeOne = /* @__PURE__ */ Symbol("decodeOne");
    var kDecodeMany = /* @__PURE__ */ Symbol("decodeMany");
    var kKeyEncoding = /* @__PURE__ */ Symbol("keyEncoding");
    var kValueEncoding = /* @__PURE__ */ Symbol("valueEncoding");
    var CommonIterator = class {
      #working = false;
      #pendingClose = null;
      #closingPromise = null;
      #count = 0;
      #signal;
      #limit;
      #ended;
      #snapshot;
      constructor(db, options) {
        if (typeof db !== "object" || db === null) {
          const hint = db === null ? "null" : typeof db;
          throw new TypeError(`The first argument must be an abstract-level database, received ${hint}`);
        }
        if (typeof options !== "object" || options === null) {
          throw new TypeError("The second argument must be an options object");
        }
        this[kKeyEncoding] = options[kKeyEncoding];
        this[kValueEncoding] = options[kValueEncoding];
        this.#limit = Number.isInteger(options.limit) && options.limit >= 0 ? options.limit : Infinity;
        this.#signal = options.signal != null ? options.signal : null;
        this.#snapshot = options.snapshot != null ? options.snapshot : null;
        this.#ended = false;
        this.db = db;
        this.db.attachResource(this);
      }
      get count() {
        return this.#count;
      }
      get limit() {
        return this.#limit;
      }
      async next() {
        this.#startWork();
        try {
          if (this.#ended || this.#count >= this.#limit) {
            this.#ended = true;
            return void 0;
          }
          let item = await this._next();
          if (item === void 0) {
            this.#ended = true;
            return void 0;
          }
          try {
            item = this[kDecodeOne](item);
          } catch (err) {
            throw new IteratorDecodeError(err);
          }
          this.#count++;
          return item;
        } finally {
          this.#endWork();
        }
      }
      async _next() {
      }
      async nextv(size, options) {
        if (!Number.isInteger(size)) {
          throw new TypeError("The first argument 'size' must be an integer");
        }
        options = getOptions(options, emptyOptions);
        if (size < 1) size = 1;
        if (this.#limit < Infinity) size = Math.min(size, this.#limit - this.#count);
        this.#startWork();
        try {
          if (this.#ended || size <= 0) {
            this.#ended = true;
            return [];
          }
          const items = await this._nextv(size, options);
          if (items.length === 0) {
            this.#ended = true;
            return items;
          }
          try {
            this[kDecodeMany](items);
          } catch (err) {
            throw new IteratorDecodeError(err);
          }
          this.#count += items.length;
          return items;
        } finally {
          this.#endWork();
        }
      }
      async _nextv(size, options) {
        const acc = [];
        while (acc.length < size) {
          const item = await this._next(options);
          if (item !== void 0) {
            acc.push(item);
          } else {
            this.#ended = true;
            break;
          }
        }
        return acc;
      }
      async all(options) {
        options = getOptions(options, emptyOptions);
        this.#startWork();
        try {
          if (this.#ended || this.#count >= this.#limit) {
            return [];
          }
          const items = await this._all(options);
          try {
            this[kDecodeMany](items);
          } catch (err) {
            throw new IteratorDecodeError(err);
          }
          this.#count += items.length;
          return items;
        } catch (err) {
          this.#endWork();
          await this.#destroy(err);
        } finally {
          this.#ended = true;
          if (this.#working) {
            this.#endWork();
            await this.close();
          }
        }
      }
      async _all(options) {
        let count = this.#count;
        const acc = [];
        while (true) {
          const size = this.#limit < Infinity ? Math.min(1e3, this.#limit - count) : 1e3;
          if (size <= 0) {
            return acc;
          }
          const items = await this._nextv(size, options);
          if (items.length === 0) {
            return acc;
          }
          acc.push.apply(acc, items);
          count += items.length;
        }
      }
      seek(target, options) {
        options = getOptions(options, emptyOptions);
        if (this.#closingPromise !== null) {
        } else if (this.#working) {
          throw new ModuleError("Iterator is busy: cannot call seek() until next() has completed", {
            code: "LEVEL_ITERATOR_BUSY"
          });
        } else {
          const keyEncoding = this.db.keyEncoding(options.keyEncoding || this[kKeyEncoding]);
          const keyFormat = keyEncoding.format;
          if (options.keyEncoding !== keyFormat) {
            options = { ...options, keyEncoding: keyFormat };
          }
          const mapped = this.db.prefixKey(keyEncoding.encode(target), keyFormat, false);
          this._seek(mapped, options);
          this.#ended = false;
        }
      }
      _seek(target, options) {
        throw new ModuleError("Iterator does not implement seek()", {
          code: "LEVEL_NOT_SUPPORTED"
        });
      }
      async close() {
        if (this.#closingPromise !== null) {
          return this.#closingPromise.catch(noop);
        }
        this.#closingPromise = new Promise((resolve, reject) => {
          this.#pendingClose = () => {
            this.#pendingClose = null;
            this.#privateClose().then(resolve, reject);
          };
        });
        if (!this.#working) {
          this.#pendingClose();
        }
        return this.#closingPromise;
      }
      async _close() {
      }
      async *[Symbol.asyncIterator]() {
        try {
          let item;
          while ((item = await this.next()) !== void 0) {
            yield item;
          }
        } catch (err) {
          await this.#destroy(err);
        } finally {
          await this.close();
        }
      }
      #startWork() {
        if (this.#closingPromise !== null) {
          throw new ModuleError("Iterator is not open: cannot read after close()", {
            code: "LEVEL_ITERATOR_NOT_OPEN"
          });
        } else if (this.#working) {
          throw new ModuleError("Iterator is busy: cannot read until previous read has completed", {
            code: "LEVEL_ITERATOR_BUSY"
          });
        } else if (this.#signal?.aborted) {
          throw new AbortError();
        }
        this.#snapshot?.ref();
        this.#working = true;
      }
      #endWork() {
        this.#working = false;
        this.#pendingClose?.();
        this.#snapshot?.unref();
      }
      async #privateClose() {
        await this._close();
        this.db.detachResource(this);
      }
      async #destroy(err) {
        try {
          await this.close();
        } catch (closeErr) {
          throw combineErrors([err, closeErr]);
        }
        throw err;
      }
    };
    if (typeof Symbol.asyncDispose === "symbol") {
      CommonIterator.prototype[Symbol.asyncDispose] = async function() {
        return this.close();
      };
    }
    var AbstractIterator = class extends CommonIterator {
      #keys;
      #values;
      constructor(db, options) {
        super(db, options);
        this.#keys = options.keys !== false;
        this.#values = options.values !== false;
      }
      [kDecodeOne](entry) {
        const key = entry[0];
        const value = entry[1];
        if (key !== void 0) {
          entry[0] = this.#keys ? this[kKeyEncoding].decode(key) : void 0;
        }
        if (value !== void 0) {
          entry[1] = this.#values ? this[kValueEncoding].decode(value) : void 0;
        }
        return entry;
      }
      [kDecodeMany](entries) {
        const keyEncoding = this[kKeyEncoding];
        const valueEncoding = this[kValueEncoding];
        for (const entry of entries) {
          const key = entry[0];
          const value = entry[1];
          if (key !== void 0) entry[0] = this.#keys ? keyEncoding.decode(key) : void 0;
          if (value !== void 0) entry[1] = this.#values ? valueEncoding.decode(value) : void 0;
        }
      }
    };
    var AbstractKeyIterator = class extends CommonIterator {
      [kDecodeOne](key) {
        return this[kKeyEncoding].decode(key);
      }
      [kDecodeMany](keys) {
        const keyEncoding = this[kKeyEncoding];
        for (let i = 0; i < keys.length; i++) {
          const key = keys[i];
          if (key !== void 0) keys[i] = keyEncoding.decode(key);
        }
      }
    };
    var AbstractValueIterator = class extends CommonIterator {
      [kDecodeOne](value) {
        return this[kValueEncoding].decode(value);
      }
      [kDecodeMany](values) {
        const valueEncoding = this[kValueEncoding];
        for (let i = 0; i < values.length; i++) {
          const value = values[i];
          if (value !== void 0) values[i] = valueEncoding.decode(value);
        }
      }
    };
    var IteratorDecodeError = class extends ModuleError {
      constructor(cause) {
        super("Iterator could not decode data", {
          code: "LEVEL_DECODE_ERROR",
          cause
        });
      }
    };
    AbstractIterator.keyEncoding = kKeyEncoding;
    AbstractIterator.valueEncoding = kValueEncoding;
    exports.AbstractIterator = AbstractIterator;
    exports.AbstractKeyIterator = AbstractKeyIterator;
    exports.AbstractValueIterator = AbstractValueIterator;
  }
});

// ../node_modules/abstract-level/lib/default-kv-iterator.js
var require_default_kv_iterator = __commonJS({
  "../node_modules/abstract-level/lib/default-kv-iterator.js"(exports) {
    "use strict";
    init_shim();
    var { AbstractKeyIterator, AbstractValueIterator } = require_abstract_iterator();
    var kIterator = /* @__PURE__ */ Symbol("iterator");
    var kHandleOne = /* @__PURE__ */ Symbol("handleOne");
    var kHandleMany = /* @__PURE__ */ Symbol("handleMany");
    var DefaultKeyIterator = class extends AbstractKeyIterator {
      constructor(db, options) {
        super(db, options);
        this[kIterator] = db.iterator({ ...options, keys: true, values: false });
      }
      [kHandleOne](entry) {
        return entry[0];
      }
      [kHandleMany](entries) {
        for (let i = 0; i < entries.length; i++) {
          entries[i] = entries[i][0];
        }
      }
    };
    var DefaultValueIterator = class extends AbstractValueIterator {
      constructor(db, options) {
        super(db, options);
        this[kIterator] = db.iterator({ ...options, keys: false, values: true });
      }
      [kHandleOne](entry) {
        return entry[1];
      }
      [kHandleMany](entries) {
        for (let i = 0; i < entries.length; i++) {
          entries[i] = entries[i][1];
        }
      }
    };
    for (const Iterator of [DefaultKeyIterator, DefaultValueIterator]) {
      Iterator.prototype._next = async function() {
        const entry = await this[kIterator].next();
        return entry === void 0 ? entry : this[kHandleOne](entry);
      };
      Iterator.prototype._nextv = async function(size, options) {
        const entries = await this[kIterator].nextv(size, options);
        this[kHandleMany](entries);
        return entries;
      };
      Iterator.prototype._all = async function(options) {
        const entries = await this[kIterator].all(options);
        this[kHandleMany](entries);
        return entries;
      };
      Iterator.prototype._seek = function(target, options) {
        this[kIterator].seek(target, options);
      };
      Iterator.prototype._close = async function() {
        return this[kIterator].close();
      };
    }
    exports.DefaultKeyIterator = DefaultKeyIterator;
    exports.DefaultValueIterator = DefaultValueIterator;
  }
});

// ../node_modules/abstract-level/lib/deferred-iterator.js
var require_deferred_iterator = __commonJS({
  "../node_modules/abstract-level/lib/deferred-iterator.js"(exports) {
    "use strict";
    init_shim();
    var { AbstractIterator, AbstractKeyIterator, AbstractValueIterator } = require_abstract_iterator();
    var ModuleError = require_module_error();
    var kNut = /* @__PURE__ */ Symbol("nut");
    var kUndefer = /* @__PURE__ */ Symbol("undefer");
    var kFactory = /* @__PURE__ */ Symbol("factory");
    var kSignalOptions = /* @__PURE__ */ Symbol("signalOptions");
    var DeferredIterator = class extends AbstractIterator {
      constructor(db, options) {
        super(db, options);
        this[kNut] = null;
        this[kFactory] = () => db.iterator(options);
        this[kSignalOptions] = { signal: options.signal };
        this.db.defer(() => this[kUndefer](), this[kSignalOptions]);
      }
    };
    var DeferredKeyIterator = class extends AbstractKeyIterator {
      constructor(db, options) {
        super(db, options);
        this[kNut] = null;
        this[kFactory] = () => db.keys(options);
        this[kSignalOptions] = { signal: options.signal };
        this.db.defer(() => this[kUndefer](), this[kSignalOptions]);
      }
    };
    var DeferredValueIterator = class extends AbstractValueIterator {
      constructor(db, options) {
        super(db, options);
        this[kNut] = null;
        this[kFactory] = () => db.values(options);
        this[kSignalOptions] = { signal: options.signal };
        this.db.defer(() => this[kUndefer](), this[kSignalOptions]);
      }
    };
    for (const Iterator of [DeferredIterator, DeferredKeyIterator, DeferredValueIterator]) {
      Iterator.prototype[kUndefer] = function() {
        if (this.db.status === "open") {
          this[kNut] = this[kFactory]();
        }
      };
      Iterator.prototype._next = async function() {
        if (this[kNut] !== null) {
          return this[kNut].next();
        } else if (this.db.status === "opening") {
          return this.db.deferAsync(() => this._next(), this[kSignalOptions]);
        } else {
          throw new ModuleError("Iterator is not open: cannot call next() after close()", {
            code: "LEVEL_ITERATOR_NOT_OPEN"
          });
        }
      };
      Iterator.prototype._nextv = async function(size, options) {
        if (this[kNut] !== null) {
          return this[kNut].nextv(size, options);
        } else if (this.db.status === "opening") {
          return this.db.deferAsync(() => this._nextv(size, options), this[kSignalOptions]);
        } else {
          throw new ModuleError("Iterator is not open: cannot call nextv() after close()", {
            code: "LEVEL_ITERATOR_NOT_OPEN"
          });
        }
      };
      Iterator.prototype._all = async function(options) {
        if (this[kNut] !== null) {
          return this[kNut].all();
        } else if (this.db.status === "opening") {
          return this.db.deferAsync(() => this._all(options), this[kSignalOptions]);
        } else {
          throw new ModuleError("Iterator is not open: cannot call all() after close()", {
            code: "LEVEL_ITERATOR_NOT_OPEN"
          });
        }
      };
      Iterator.prototype._seek = function(target, options) {
        if (this[kNut] !== null) {
          this[kNut]._seek(target, options);
        } else if (this.db.status === "opening") {
          this.db.defer(() => this._seek(target, options), this[kSignalOptions]);
        }
      };
      Iterator.prototype._close = async function() {
        if (this[kNut] !== null) {
          return this[kNut].close();
        } else if (this.db.status === "opening") {
          return this.db.deferAsync(() => this._close());
        }
      };
    }
    exports.DeferredIterator = DeferredIterator;
    exports.DeferredKeyIterator = DeferredKeyIterator;
    exports.DeferredValueIterator = DeferredValueIterator;
  }
});

// ../node_modules/abstract-level/lib/prefixes.js
var require_prefixes = __commonJS({
  "../node_modules/abstract-level/lib/prefixes.js"(exports) {
    "use strict";
    init_shim();
    exports.prefixDescendantKey = function(key, keyFormat, descendant, ancestor) {
      while (descendant !== null && descendant !== ancestor) {
        key = descendant.prefixKey(key, keyFormat, true);
        descendant = descendant.parent;
      }
      return key;
    };
    exports.isDescendant = function(db, ancestor) {
      while (true) {
        if (db.parent == null) return false;
        if (db.parent === ancestor) return true;
        db = db.parent;
      }
    };
  }
});

// ../node_modules/abstract-level/lib/prewrite-batch.js
var require_prewrite_batch = __commonJS({
  "../node_modules/abstract-level/lib/prewrite-batch.js"(exports) {
    "use strict";
    init_shim();
    var { prefixDescendantKey, isDescendant } = require_prefixes();
    var PrewriteBatch = class {
      #db;
      #privateOperations;
      #publicOperations;
      constructor(db, privateOperations, publicOperations) {
        this.#db = db;
        this.#privateOperations = privateOperations;
        this.#publicOperations = publicOperations;
      }
      add(op) {
        const isPut = op.type === "put";
        const delegated = op.sublevel != null;
        const db = delegated ? op.sublevel : this.#db;
        db._assertValidKey(op.key);
        op.keyEncoding = db.keyEncoding(op.keyEncoding);
        if (isPut) {
          db._assertValidValue(op.value);
          op.valueEncoding = db.valueEncoding(op.valueEncoding);
        } else if (op.type !== "del") {
          throw new TypeError("A batch operation must have a type property that is 'put' or 'del'");
        }
        const keyEncoding = op.keyEncoding;
        const preencodedKey = keyEncoding.encode(op.key);
        const keyFormat = keyEncoding.format;
        const siblings = delegated && !isDescendant(op.sublevel, this.#db) && op.sublevel !== this.#db;
        const encodedKey = delegated && !siblings ? prefixDescendantKey(preencodedKey, keyFormat, db, this.#db) : preencodedKey;
        if (delegated && !siblings) {
          op.sublevel = null;
        }
        let publicOperation = null;
        if (this.#publicOperations !== null && !siblings) {
          publicOperation = { ...op };
          publicOperation.encodedKey = encodedKey;
          if (delegated) {
            publicOperation.key = encodedKey;
            publicOperation.keyEncoding = this.#db.keyEncoding(keyFormat);
          }
          this.#publicOperations.push(publicOperation);
        }
        op.key = siblings ? encodedKey : this.#db.prefixKey(encodedKey, keyFormat, true);
        op.keyEncoding = keyFormat;
        if (isPut) {
          const valueEncoding = op.valueEncoding;
          const encodedValue = valueEncoding.encode(op.value);
          const valueFormat = valueEncoding.format;
          op.value = encodedValue;
          op.valueEncoding = valueFormat;
          if (publicOperation !== null) {
            publicOperation.encodedValue = encodedValue;
            if (delegated) {
              publicOperation.value = encodedValue;
              publicOperation.valueEncoding = this.#db.valueEncoding(valueFormat);
            }
          }
        }
        this.#privateOperations.push(op);
        return this;
      }
    };
    exports.PrewriteBatch = PrewriteBatch;
  }
});

// ../node_modules/abstract-level/abstract-chained-batch.js
var require_abstract_chained_batch = __commonJS({
  "../node_modules/abstract-level/abstract-chained-batch.js"(exports) {
    "use strict";
    init_shim();
    var combineErrors = require_maybe_combine_errors();
    var ModuleError = require_module_error();
    var { getOptions, emptyOptions, noop } = require_common();
    var { prefixDescendantKey, isDescendant } = require_prefixes();
    var { PrewriteBatch } = require_prewrite_batch();
    var kPublicOperations = /* @__PURE__ */ Symbol("publicOperations");
    var kPrivateOperations = /* @__PURE__ */ Symbol("privateOperations");
    var AbstractChainedBatch = class {
      #status = "open";
      #length = 0;
      #closePromise = null;
      #publicOperations;
      #prewriteRun;
      #prewriteBatch;
      #prewriteData;
      #addMode;
      constructor(db, options) {
        if (typeof db !== "object" || db === null) {
          const hint = db === null ? "null" : typeof db;
          throw new TypeError(`The first argument must be an abstract-level database, received ${hint}`);
        }
        const enableWriteEvent = db.listenerCount("write") > 0;
        const enablePrewriteHook = !db.hooks.prewrite.noop;
        this.#publicOperations = enableWriteEvent ? [] : null;
        this.#addMode = getOptions(options, emptyOptions).add === true;
        if (enablePrewriteHook) {
          const data = new PrewriteData([], enableWriteEvent ? [] : null);
          this.#prewriteData = data;
          this.#prewriteBatch = new PrewriteBatch(db, data[kPrivateOperations], data[kPublicOperations]);
          this.#prewriteRun = db.hooks.prewrite.run;
        } else {
          this.#prewriteData = null;
          this.#prewriteBatch = null;
          this.#prewriteRun = null;
        }
        this.db = db;
        this.db.attachResource(this);
      }
      get length() {
        if (this.#prewriteData !== null) {
          return this.#length + this.#prewriteData.length;
        } else {
          return this.#length;
        }
      }
      put(key, value, options) {
        this.#assertStatus();
        options = getOptions(options, emptyOptions);
        const delegated = options.sublevel != null;
        const db = delegated ? options.sublevel : this.db;
        db._assertValidKey(key);
        db._assertValidValue(value);
        const op = {
          ...options,
          type: "put",
          key,
          value,
          keyEncoding: db.keyEncoding(options.keyEncoding),
          valueEncoding: db.valueEncoding(options.valueEncoding)
        };
        if (this.#prewriteRun !== null) {
          try {
            this.#prewriteRun(op, this.#prewriteBatch);
            op.keyEncoding = db.keyEncoding(op.keyEncoding);
            op.valueEncoding = db.valueEncoding(op.valueEncoding);
          } catch (err) {
            throw new ModuleError("The prewrite hook failed on batch.put()", {
              code: "LEVEL_HOOK_ERROR",
              cause: err
            });
          }
        }
        const keyEncoding = op.keyEncoding;
        const preencodedKey = keyEncoding.encode(op.key);
        const keyFormat = keyEncoding.format;
        const siblings = delegated && !isDescendant(op.sublevel, this.db) && op.sublevel !== this.db;
        const encodedKey = delegated && !siblings ? prefixDescendantKey(preencodedKey, keyFormat, db, this.db) : preencodedKey;
        const valueEncoding = op.valueEncoding;
        const encodedValue = valueEncoding.encode(op.value);
        const valueFormat = valueEncoding.format;
        if (delegated && !siblings) {
          op.sublevel = null;
        }
        if (this.#publicOperations !== null && !siblings) {
          const publicOperation = { ...op };
          publicOperation.encodedKey = encodedKey;
          publicOperation.encodedValue = encodedValue;
          if (delegated) {
            publicOperation.key = encodedKey;
            publicOperation.value = encodedValue;
            publicOperation.keyEncoding = this.db.keyEncoding(keyFormat);
            publicOperation.valueEncoding = this.db.valueEncoding(valueFormat);
          }
          this.#publicOperations.push(publicOperation);
        }
        op.key = siblings ? encodedKey : this.db.prefixKey(encodedKey, keyFormat, true);
        op.value = encodedValue;
        op.keyEncoding = keyFormat;
        op.valueEncoding = valueFormat;
        if (this.#addMode) {
          this._add(op);
        } else {
          this._put(op.key, encodedValue, op);
        }
        this.#length++;
        return this;
      }
      _put(key, value, options) {
      }
      del(key, options) {
        this.#assertStatus();
        options = getOptions(options, emptyOptions);
        const delegated = options.sublevel != null;
        const db = delegated ? options.sublevel : this.db;
        db._assertValidKey(key);
        const op = {
          ...options,
          type: "del",
          key,
          keyEncoding: db.keyEncoding(options.keyEncoding)
        };
        if (this.#prewriteRun !== null) {
          try {
            this.#prewriteRun(op, this.#prewriteBatch);
            op.keyEncoding = db.keyEncoding(op.keyEncoding);
          } catch (err) {
            throw new ModuleError("The prewrite hook failed on batch.del()", {
              code: "LEVEL_HOOK_ERROR",
              cause: err
            });
          }
        }
        const keyEncoding = op.keyEncoding;
        const preencodedKey = keyEncoding.encode(op.key);
        const keyFormat = keyEncoding.format;
        const encodedKey = delegated ? prefixDescendantKey(preencodedKey, keyFormat, db, this.db) : preencodedKey;
        if (delegated) op.sublevel = null;
        if (this.#publicOperations !== null) {
          const publicOperation = { ...op };
          publicOperation.encodedKey = encodedKey;
          if (delegated) {
            publicOperation.key = encodedKey;
            publicOperation.keyEncoding = this.db.keyEncoding(keyFormat);
          }
          this.#publicOperations.push(publicOperation);
        }
        op.key = this.db.prefixKey(encodedKey, keyFormat, true);
        op.keyEncoding = keyFormat;
        if (this.#addMode) {
          this._add(op);
        } else {
          this._del(op.key, op);
        }
        this.#length++;
        return this;
      }
      _del(key, options) {
      }
      _add(op) {
      }
      clear() {
        this.#assertStatus();
        this._clear();
        if (this.#publicOperations !== null) this.#publicOperations = [];
        if (this.#prewriteData !== null) this.#prewriteData.clear();
        this.#length = 0;
        return this;
      }
      _clear() {
      }
      async write(options) {
        this.#assertStatus();
        options = getOptions(options);
        if (this.#length === 0) {
          return this.close();
        } else {
          this.#status = "writing";
          const close = this.#prepareClose();
          try {
            if (this.#prewriteData !== null) {
              const publicOperations = this.#prewriteData[kPublicOperations];
              const privateOperations = this.#prewriteData[kPrivateOperations];
              const length = this.#prewriteData.length;
              for (let i = 0; i < length; i++) {
                const op = privateOperations[i];
                if (this.#addMode) {
                  this._add(op);
                } else if (op.type === "put") {
                  this._put(op.key, op.value, op);
                } else {
                  this._del(op.key, op);
                }
              }
              if (publicOperations !== null && length !== 0) {
                this.#publicOperations = this.#publicOperations.concat(publicOperations);
              }
            }
            await this._write(options);
          } catch (err) {
            close();
            try {
              await this.#closePromise;
            } catch (closeErr) {
              err = combineErrors([err, closeErr]);
            }
            throw err;
          }
          close();
          if (this.#publicOperations !== null) {
            this.db.emit("write", this.#publicOperations);
          }
          return this.#closePromise;
        }
      }
      async _write(options) {
      }
      async close() {
        if (this.#closePromise !== null) {
          return this.#closePromise.catch(noop);
        } else {
          this.#prepareClose()();
          return this.#closePromise;
        }
      }
      async _close() {
      }
      #assertStatus() {
        if (this.#status !== "open") {
          throw new ModuleError("Batch is not open: cannot change operations after write() or close()", {
            code: "LEVEL_BATCH_NOT_OPEN"
          });
        }
        if (this.db.status !== "open") {
          throw new ModuleError("Database is not open", {
            code: "LEVEL_DATABASE_NOT_OPEN"
          });
        }
      }
      #prepareClose() {
        let close;
        this.#closePromise = new Promise((resolve, reject) => {
          close = () => {
            this.#privateClose().then(resolve, reject);
          };
        });
        return close;
      }
      async #privateClose() {
        this.#status = "closing";
        await this._close();
        this.db.detachResource(this);
      }
    };
    if (typeof Symbol.asyncDispose === "symbol") {
      AbstractChainedBatch.prototype[Symbol.asyncDispose] = async function() {
        return this.close();
      };
    }
    var PrewriteData = class {
      constructor(privateOperations, publicOperations) {
        this[kPrivateOperations] = privateOperations;
        this[kPublicOperations] = publicOperations;
      }
      get length() {
        return this[kPrivateOperations].length;
      }
      clear() {
        for (const k of [kPublicOperations, kPrivateOperations]) {
          const ops = this[k];
          if (ops !== null) {
            ops.splice(0, ops.length);
          }
        }
      }
    };
    exports.AbstractChainedBatch = AbstractChainedBatch;
  }
});

// ../node_modules/abstract-level/lib/default-chained-batch.js
var require_default_chained_batch = __commonJS({
  "../node_modules/abstract-level/lib/default-chained-batch.js"(exports) {
    "use strict";
    init_shim();
    var { AbstractChainedBatch } = require_abstract_chained_batch();
    var DefaultChainedBatch = class extends AbstractChainedBatch {
      #encoded = [];
      constructor(db) {
        super(db, { add: true });
      }
      _add(op) {
        this.#encoded.push(op);
      }
      _clear() {
        this.#encoded = [];
      }
      async _write(options) {
        return this.db._batch(this.#encoded, options);
      }
    };
    exports.DefaultChainedBatch = DefaultChainedBatch;
  }
});

// ../node_modules/abstract-level/lib/hooks.js
var require_hooks = __commonJS({
  "../node_modules/abstract-level/lib/hooks.js"(exports) {
    "use strict";
    init_shim();
    var { noop } = require_common();
    var DatabaseHooks = class {
      constructor() {
        this.postopen = new Hook({ async: true });
        this.prewrite = new Hook({ async: false });
        this.newsub = new Hook({ async: false });
      }
    };
    var Hook = class {
      #functions = /* @__PURE__ */ new Set();
      #isAsync;
      constructor(options) {
        this.#isAsync = options.async;
        this.noop = true;
        this.run = this.#runner();
      }
      add(fn) {
        assertFunction(fn);
        this.#functions.add(fn);
        this.noop = false;
        this.run = this.#runner();
      }
      delete(fn) {
        assertFunction(fn);
        this.#functions.delete(fn);
        this.noop = this.#functions.size === 0;
        this.run = this.#runner();
      }
      #runner() {
        if (this.noop) {
          return noop;
        } else if (this.#functions.size === 1) {
          const [fn] = this.#functions;
          return fn;
        } else if (this.#isAsync) {
          const run = async function(functions, ...args) {
            for (const fn of functions) {
              await fn(...args);
            }
          };
          return run.bind(null, Array.from(this.#functions));
        } else {
          const run = function(functions, ...args) {
            for (const fn of functions) {
              fn(...args);
            }
          };
          return run.bind(null, Array.from(this.#functions));
        }
      }
    };
    var assertFunction = function(fn) {
      if (typeof fn !== "function") {
        const hint = fn === null ? "null" : typeof fn;
        throw new TypeError(`The first argument must be a function, received ${hint}`);
      }
    };
    exports.DatabaseHooks = DatabaseHooks;
  }
});

// ../node_modules/abstract-level/lib/event-monitor.js
var require_event_monitor = __commonJS({
  "../node_modules/abstract-level/lib/event-monitor.js"(exports) {
    "use strict";
    init_shim();
    var { deprecate } = require_common();
    exports.EventMonitor = class EventMonitor {
      constructor(emitter) {
        this.write = false;
        const beforeAdded = (name) => {
          if (name === "write") {
            this.write = true;
          }
          if (name === "put" || name === "del" || name === "batch") {
            deprecate(`The '${name}' event has been removed in favor of 'write'`);
          }
        };
        const afterRemoved = (name) => {
          if (name === "write") {
            this.write = emitter.listenerCount("write") > 0;
          }
        };
        emitter.on("newListener", beforeAdded);
        emitter.on("removeListener", afterRemoved);
      }
    };
  }
});

// ../node_modules/abstract-level/lib/deferred-queue.js
var require_deferred_queue = __commonJS({
  "../node_modules/abstract-level/lib/deferred-queue.js"(exports) {
    "use strict";
    init_shim();
    var { getOptions, emptyOptions } = require_common();
    var { AbortError } = require_errors();
    var DeferredOperation = class {
      constructor(fn, signal) {
        this.fn = fn;
        this.signal = signal;
      }
    };
    var DeferredQueue = class {
      #operations;
      #signals;
      constructor() {
        this.#operations = [];
        this.#signals = /* @__PURE__ */ new Set();
      }
      add(fn, options) {
        options = getOptions(options, emptyOptions);
        const signal = options.signal;
        if (signal == null) {
          this.#operations.push(new DeferredOperation(fn, null));
          return;
        }
        if (signal.aborted) {
          fn(new AbortError());
          return;
        }
        if (!this.#signals.has(signal)) {
          this.#signals.add(signal);
          signal.addEventListener("abort", this.#handleAbort, { once: true });
        }
        this.#operations.push(new DeferredOperation(fn, signal));
      }
      drain() {
        const operations = this.#operations;
        const signals = this.#signals;
        this.#operations = [];
        this.#signals = /* @__PURE__ */ new Set();
        for (const signal of signals) {
          signal.removeEventListener("abort", this.#handleAbort);
        }
        for (const operation of operations) {
          operation.fn.call(null);
        }
      }
      #handleAbort = (ev) => {
        const signal = ev.target;
        const err = new AbortError();
        const aborted = [];
        this.#operations = this.#operations.filter(function(operation) {
          if (operation.signal !== null && operation.signal === signal) {
            aborted.push(operation);
            return false;
          } else {
            return true;
          }
        });
        this.#signals.delete(signal);
        for (const operation of aborted) {
          operation.fn.call(null, err);
        }
      };
    };
    exports.DeferredQueue = DeferredQueue;
  }
});

// ../node_modules/abstract-level/lib/range-options.js
var require_range_options = __commonJS({
  "../node_modules/abstract-level/lib/range-options.js"(exports, module2) {
    "use strict";
    init_shim();
    var hasOwnProperty = Object.prototype.hasOwnProperty;
    var rangeOptions = /* @__PURE__ */ new Set(["lt", "lte", "gt", "gte"]);
    module2.exports = function(options, keyEncoding) {
      const result = {};
      for (const k in options) {
        if (!hasOwnProperty.call(options, k)) continue;
        if (k === "keyEncoding" || k === "valueEncoding") continue;
        if (rangeOptions.has(k)) {
          result[k] = keyEncoding.encode(options[k]);
        } else {
          result[k] = options[k];
        }
      }
      result.reverse = !!result.reverse;
      result.limit = Number.isInteger(result.limit) && result.limit >= 0 ? result.limit : -1;
      return result;
    };
  }
});

// ../node_modules/abstract-level/lib/abstract-sublevel-iterator.js
var require_abstract_sublevel_iterator = __commonJS({
  "../node_modules/abstract-level/lib/abstract-sublevel-iterator.js"(exports) {
    "use strict";
    init_shim();
    var { AbstractIterator, AbstractKeyIterator, AbstractValueIterator } = require_abstract_iterator();
    var AbstractSublevelIterator = class extends AbstractIterator {
      #iterator;
      #unfix;
      constructor(db, options, iterator, unfix) {
        super(db, options);
        this.#iterator = iterator;
        this.#unfix = unfix;
      }
      async _next() {
        const entry = await this.#iterator.next();
        if (entry !== void 0) {
          const key = entry[0];
          if (key !== void 0) entry[0] = this.#unfix(key);
        }
        return entry;
      }
      async _nextv(size, options) {
        const entries = await this.#iterator.nextv(size, options);
        const unfix = this.#unfix;
        for (const entry of entries) {
          const key = entry[0];
          if (key !== void 0) entry[0] = unfix(key);
        }
        return entries;
      }
      async _all(options) {
        const entries = await this.#iterator.all(options);
        const unfix = this.#unfix;
        for (const entry of entries) {
          const key = entry[0];
          if (key !== void 0) entry[0] = unfix(key);
        }
        return entries;
      }
      _seek(target, options) {
        this.#iterator.seek(target, options);
      }
      async _close() {
        return this.#iterator.close();
      }
    };
    var AbstractSublevelKeyIterator = class extends AbstractKeyIterator {
      #iterator;
      #unfix;
      constructor(db, options, iterator, unfix) {
        super(db, options);
        this.#iterator = iterator;
        this.#unfix = unfix;
      }
      async _next() {
        const key = await this.#iterator.next();
        return key === void 0 ? key : this.#unfix(key);
      }
      async _nextv(size, options) {
        const keys = await this.#iterator.nextv(size, options);
        const unfix = this.#unfix;
        for (let i = 0; i < keys.length; i++) {
          const key = keys[i];
          if (key !== void 0) keys[i] = unfix(key);
        }
        return keys;
      }
      async _all(options) {
        const keys = await this.#iterator.all(options);
        const unfix = this.#unfix;
        for (let i = 0; i < keys.length; i++) {
          const key = keys[i];
          if (key !== void 0) keys[i] = unfix(key);
        }
        return keys;
      }
      _seek(target, options) {
        this.#iterator.seek(target, options);
      }
      async _close() {
        return this.#iterator.close();
      }
    };
    var AbstractSublevelValueIterator = class extends AbstractValueIterator {
      #iterator;
      constructor(db, options, iterator) {
        super(db, options);
        this.#iterator = iterator;
      }
      async _next() {
        return this.#iterator.next();
      }
      async _nextv(size, options) {
        return this.#iterator.nextv(size, options);
      }
      async _all(options) {
        return this.#iterator.all(options);
      }
      _seek(target, options) {
        this.#iterator.seek(target, options);
      }
      async _close() {
        return this.#iterator.close();
      }
    };
    exports.AbstractSublevelIterator = AbstractSublevelIterator;
    exports.AbstractSublevelKeyIterator = AbstractSublevelKeyIterator;
    exports.AbstractSublevelValueIterator = AbstractSublevelValueIterator;
  }
});

// ../node_modules/abstract-level/lib/abstract-sublevel.js
var require_abstract_sublevel = __commonJS({
  "../node_modules/abstract-level/lib/abstract-sublevel.js"(exports, module2) {
    "use strict";
    init_shim();
    var ModuleError = require_module_error();
    var { Buffer: Buffer5 } = require_buffer2() || {};
    var {
      AbstractSublevelIterator,
      AbstractSublevelKeyIterator,
      AbstractSublevelValueIterator
    } = require_abstract_sublevel_iterator();
    var kRoot = /* @__PURE__ */ Symbol("root");
    var textEncoder = new TextEncoder();
    var defaults = { separator: "!" };
    module2.exports = function({ AbstractLevel }) {
      class AbstractSublevel extends AbstractLevel {
        #globalPrefix;
        #localPrefix;
        #localPath;
        #globalPath;
        #globalUpperBound;
        #parent;
        #unfix;
        static defaults(options) {
          if (options == null) {
            return defaults;
          } else if (!options.separator) {
            return { ...options, separator: "!" };
          } else {
            return options;
          }
        }
        constructor(db, name, options) {
          const { separator, manifest, ...forward } = AbstractSublevel.defaults(options);
          const names = [].concat(name).map((name2) => trim(name2, separator));
          const reserved = separator.charCodeAt(0) + 1;
          const root = db[kRoot] || db;
          if (!names.every((name2) => textEncoder.encode(name2).every((x) => x > reserved && x < 127))) {
            throw new ModuleError(`Sublevel name must use bytes > ${reserved} < ${127}`, {
              code: "LEVEL_INVALID_PREFIX"
            });
          }
          super(mergeManifests(db, manifest), forward);
          const localPrefix = names.map((name2) => separator + name2 + separator).join("");
          const globalPrefix = (db.prefix || "") + localPrefix;
          const globalUpperBound = globalPrefix.slice(0, -1) + String.fromCharCode(reserved);
          this[kRoot] = root;
          this.#parent = db;
          this.#localPath = names;
          this.#globalPath = db.prefix ? db.path().concat(names) : names;
          this.#globalPrefix = new MultiFormat(globalPrefix);
          this.#globalUpperBound = new MultiFormat(globalUpperBound);
          this.#localPrefix = new MultiFormat(localPrefix);
          this.#unfix = new Unfixer();
        }
        prefixKey(key, keyFormat, local) {
          const prefix = local ? this.#localPrefix : this.#globalPrefix;
          if (keyFormat === "utf8") {
            return prefix.utf8 + key;
          } else if (key.byteLength === 0) {
            return prefix[keyFormat];
          } else if (keyFormat === "view") {
            const view = prefix.view;
            const result = new Uint8Array(view.byteLength + key.byteLength);
            result.set(view, 0);
            result.set(key, view.byteLength);
            return result;
          } else {
            const buffer = prefix.buffer;
            return Buffer5.concat([buffer, key], buffer.byteLength + key.byteLength);
          }
        }
        // Not exposed for now.
        #prefixRange(range, keyFormat) {
          if (range.gte !== void 0) {
            range.gte = this.prefixKey(range.gte, keyFormat, false);
          } else if (range.gt !== void 0) {
            range.gt = this.prefixKey(range.gt, keyFormat, false);
          } else {
            range.gte = this.#globalPrefix[keyFormat];
          }
          if (range.lte !== void 0) {
            range.lte = this.prefixKey(range.lte, keyFormat, false);
          } else if (range.lt !== void 0) {
            range.lt = this.prefixKey(range.lt, keyFormat, false);
          } else {
            range.lte = this.#globalUpperBound[keyFormat];
          }
        }
        get prefix() {
          return this.#globalPrefix.utf8;
        }
        get db() {
          return this[kRoot];
        }
        get parent() {
          return this.#parent;
        }
        path(local = false) {
          return local ? this.#localPath : this.#globalPath;
        }
        async _open(options) {
          await this.#parent.open({ passive: true });
          this.#parent.attachResource(this);
        }
        async _close() {
          this.#parent.detachResource(this);
        }
        async _put(key, value, options) {
          return this.#parent.put(key, value, options);
        }
        async _get(key, options) {
          return this.#parent.get(key, options);
        }
        _getSync(key, options) {
          return this.#parent.getSync(key, options);
        }
        async _getMany(keys, options) {
          return this.#parent.getMany(keys, options);
        }
        async _has(key, options) {
          return this.#parent.has(key, options);
        }
        async _hasMany(keys, options) {
          return this.#parent.hasMany(keys, options);
        }
        async _del(key, options) {
          return this.#parent.del(key, options);
        }
        async _batch(operations, options) {
          return this.#parent.batch(operations, options);
        }
        // TODO: call parent instead of root
        async _clear(options) {
          this.#prefixRange(options, options.keyEncoding);
          return this[kRoot].clear(options);
        }
        // TODO: call parent instead of root
        _iterator(options) {
          this.#prefixRange(options, options.keyEncoding);
          const iterator = this[kRoot].iterator(options);
          const unfix = this.#unfix.get(this.#globalPrefix.utf8.length, options.keyEncoding);
          return new AbstractSublevelIterator(this, options, iterator, unfix);
        }
        _keys(options) {
          this.#prefixRange(options, options.keyEncoding);
          const iterator = this[kRoot].keys(options);
          const unfix = this.#unfix.get(this.#globalPrefix.utf8.length, options.keyEncoding);
          return new AbstractSublevelKeyIterator(this, options, iterator, unfix);
        }
        _values(options) {
          this.#prefixRange(options, options.keyEncoding);
          const iterator = this[kRoot].values(options);
          return new AbstractSublevelValueIterator(this, options, iterator);
        }
        _snapshot(options) {
          return this[kRoot].snapshot(options);
        }
      }
      return { AbstractSublevel };
    };
    var mergeManifests = function(parent, manifest) {
      return {
        // Inherit manifest of parent db
        ...parent.supports,
        // Disable unsupported features
        createIfMissing: false,
        errorIfExists: false,
        // Unset additional events because we're not forwarding them
        events: {},
        // Unset additional methods (like approximateSize) which we can't support here unless
        // the AbstractSublevel class is overridden by an implementation of `abstract-level`.
        additionalMethods: {},
        // Inherit manifest of custom AbstractSublevel subclass. Such a class is not
        // allowed to override encodings.
        ...manifest,
        encodings: {
          utf8: supportsEncoding(parent, "utf8"),
          buffer: supportsEncoding(parent, "buffer"),
          view: supportsEncoding(parent, "view")
        }
      };
    };
    var supportsEncoding = function(parent, encoding) {
      return parent.supports.encodings[encoding] ? parent.keyEncoding(encoding).name === encoding : false;
    };
    var MultiFormat = class {
      constructor(key) {
        this.utf8 = key;
        this.view = textEncoder.encode(key);
        this.buffer = Buffer5 ? Buffer5.from(this.view.buffer, 0, this.view.byteLength) : {};
      }
    };
    var Unfixer = class {
      constructor() {
        this.cache = /* @__PURE__ */ new Map();
      }
      get(prefixLength, keyFormat) {
        let unfix = this.cache.get(keyFormat);
        if (unfix === void 0) {
          if (keyFormat === "view") {
            unfix = function(prefixLength2, key) {
              return key.subarray(prefixLength2);
            }.bind(null, prefixLength);
          } else {
            unfix = function(prefixLength2, key) {
              return key.slice(prefixLength2);
            }.bind(null, prefixLength);
          }
          this.cache.set(keyFormat, unfix);
        }
        return unfix;
      }
    };
    var trim = function(str, char) {
      let start = 0;
      let end = str.length;
      while (start < end && str[start] === char) start++;
      while (end > start && str[end - 1] === char) end--;
      return str.slice(start, end);
    };
  }
});

// ../node_modules/abstract-level/abstract-level.js
var require_abstract_level = __commonJS({
  "../node_modules/abstract-level/abstract-level.js"(exports) {
    "use strict";
    init_shim();
    var { supports } = require_level_supports();
    var { Transcoder } = require_level_transcoder();
    var { EventEmitter } = require_events();
    var ModuleError = require_module_error();
    var combineErrors = require_maybe_combine_errors();
    var { AbstractIterator } = require_abstract_iterator();
    var { DefaultKeyIterator, DefaultValueIterator } = require_default_kv_iterator();
    var { DeferredIterator, DeferredKeyIterator, DeferredValueIterator } = require_deferred_iterator();
    var { DefaultChainedBatch } = require_default_chained_batch();
    var { DatabaseHooks } = require_hooks();
    var { PrewriteBatch } = require_prewrite_batch();
    var { EventMonitor } = require_event_monitor();
    var { getOptions, noop, emptyOptions, resolvedPromise } = require_common();
    var { prefixDescendantKey, isDescendant } = require_prefixes();
    var { DeferredQueue } = require_deferred_queue();
    var rangeOptions = require_range_options();
    var AbstractLevel = class extends EventEmitter {
      #status = "opening";
      #deferOpen = true;
      #statusChange = null;
      #statusLocked = false;
      #resources;
      #queue;
      #options;
      #defaultOptions;
      #transcoder;
      #keyEncoding;
      #valueEncoding;
      #eventMonitor;
      constructor(manifest, options) {
        super();
        if (typeof manifest !== "object" || manifest === null) {
          throw new TypeError("The first argument 'manifest' must be an object");
        }
        options = getOptions(options);
        const { keyEncoding, valueEncoding, passive, ...forward } = options;
        this.#resources = /* @__PURE__ */ new Set();
        this.#queue = new DeferredQueue();
        this.#options = forward;
        const implicitSnapshots = manifest.snapshots !== false && manifest.implicitSnapshots !== false;
        this.hooks = new DatabaseHooks();
        this.supports = supports(manifest, {
          deferredOpen: true,
          seek: true,
          implicitSnapshots,
          permanence: manifest.permanence !== false,
          encodings: manifest.encodings || {},
          events: {
            ...manifest.events,
            opening: true,
            open: true,
            closing: true,
            closed: true,
            write: true,
            clear: true
          }
        });
        this.#eventMonitor = new EventMonitor(this);
        this.#transcoder = new Transcoder(formats(this));
        this.#keyEncoding = this.#transcoder.encoding(keyEncoding || "utf8");
        this.#valueEncoding = this.#transcoder.encoding(valueEncoding || "utf8");
        for (const encoding of this.#transcoder.encodings()) {
          if (!this.supports.encodings[encoding.commonName]) {
            this.supports.encodings[encoding.commonName] = true;
          }
        }
        this.#defaultOptions = {
          empty: emptyOptions,
          entry: Object.freeze({
            keyEncoding: this.#keyEncoding.commonName,
            valueEncoding: this.#valueEncoding.commonName
          }),
          entryFormat: Object.freeze({
            keyEncoding: this.#keyEncoding.format,
            valueEncoding: this.#valueEncoding.format
          }),
          key: Object.freeze({
            keyEncoding: this.#keyEncoding.commonName
          }),
          keyFormat: Object.freeze({
            keyEncoding: this.#keyEncoding.format
          }),
          owner: Object.freeze({
            owner: this
          })
        };
        queueMicrotask(() => {
          if (this.#deferOpen) {
            this.open({ passive: false }).catch(noop);
          }
        });
      }
      get status() {
        return this.#status;
      }
      get parent() {
        return null;
      }
      keyEncoding(encoding) {
        return this.#transcoder.encoding(encoding ?? this.#keyEncoding);
      }
      valueEncoding(encoding) {
        return this.#transcoder.encoding(encoding ?? this.#valueEncoding);
      }
      async open(options) {
        options = { ...this.#options, ...getOptions(options) };
        options.createIfMissing = options.createIfMissing !== false;
        options.errorIfExists = !!options.errorIfExists;
        const postopen = this.hooks.postopen.noop ? null : this.hooks.postopen.run;
        const passive = options.passive;
        if (passive && this.#deferOpen) {
          await void 0;
        }
        this.#assertUnlocked();
        while (this.#statusChange !== null) await this.#statusChange.catch(noop);
        this.#assertUnlocked();
        if (passive) {
          if (this.#status !== "open") throw new NotOpenError();
        } else if (this.#status === "closed" || this.#deferOpen) {
          this.#deferOpen = false;
          this.#statusChange = resolvedPromise;
          this.#statusChange = (async () => {
            this.#status = "opening";
            try {
              this.emit("opening");
              await this._open(options);
            } catch (err) {
              this.#status = "closed";
              this.#queue.drain();
              try {
                await this.#closeResources();
              } catch (resourceErr) {
                err = combineErrors([err, resourceErr]);
              }
              throw new NotOpenError(err);
            }
            this.#status = "open";
            if (postopen !== null) {
              let hookErr;
              try {
                this.#statusLocked = true;
                await postopen(options);
              } catch (err) {
                hookErr = convertRejection(err);
              } finally {
                this.#statusLocked = false;
              }
              if (hookErr) {
                this.#status = "closing";
                this.#queue.drain();
                try {
                  await this.#closeResources();
                  await this._close();
                } catch (closeErr) {
                  this.#statusLocked = true;
                  hookErr = combineErrors([hookErr, closeErr]);
                }
                this.#status = "closed";
                throw new ModuleError("The postopen hook failed on open()", {
                  code: "LEVEL_HOOK_ERROR",
                  cause: hookErr
                });
              }
            }
            this.#queue.drain();
            this.emit("open");
          })();
          try {
            await this.#statusChange;
          } finally {
            this.#statusChange = null;
          }
        } else if (this.#status !== "open") {
          throw new NotOpenError();
        }
      }
      async _open(options) {
      }
      async close() {
        this.#assertUnlocked();
        while (this.#statusChange !== null) await this.#statusChange.catch(noop);
        this.#assertUnlocked();
        if (this.#status === "open" || this.#deferOpen) {
          const fromInitial = this.#deferOpen;
          this.#deferOpen = false;
          this.#statusChange = resolvedPromise;
          this.#statusChange = (async () => {
            this.#status = "closing";
            this.#queue.drain();
            try {
              this.emit("closing");
              await this.#closeResources();
              if (!fromInitial) await this._close();
            } catch (err) {
              this.#status = "open";
              this.#queue.drain();
              throw new NotClosedError(err);
            }
            this.#status = "closed";
            this.#queue.drain();
            this.emit("closed");
          })();
          try {
            await this.#statusChange;
          } finally {
            this.#statusChange = null;
          }
        } else if (this.#status !== "closed") {
          throw new NotClosedError();
        }
      }
      async #closeResources() {
        if (this.#resources.size === 0) {
          return;
        }
        const resources = Array.from(this.#resources);
        const promises = resources.map(closeResource);
        const results = await Promise.allSettled(promises);
        const errors = [];
        for (let i = 0; i < results.length; i++) {
          if (results[i].status === "fulfilled") {
            this.#resources.delete(resources[i]);
          } else {
            errors.push(convertRejection(results[i].reason));
          }
        }
        if (errors.length > 0) {
          throw combineErrors(errors);
        }
      }
      async _close() {
      }
      async get(key, options) {
        options = getOptions(options, this.#defaultOptions.entry);
        if (this.#status === "opening") {
          return this.deferAsync(() => this.get(key, options));
        }
        this.#assertOpen();
        this._assertValidKey(key);
        const snapshot = options.snapshot;
        const keyEncoding = this.keyEncoding(options.keyEncoding);
        const valueEncoding = this.valueEncoding(options.valueEncoding);
        const keyFormat = keyEncoding.format;
        const valueFormat = valueEncoding.format;
        if (options === this.#defaultOptions.entry) {
          options = this.#defaultOptions.entryFormat;
        } else if (options.keyEncoding !== keyFormat || options.valueEncoding !== valueFormat) {
          options = { ...options, keyEncoding: keyFormat, valueEncoding: valueFormat };
        }
        const encodedKey = keyEncoding.encode(key);
        const mappedKey = this.prefixKey(encodedKey, keyFormat, true);
        snapshot?.ref();
        let value;
        try {
          value = await this._get(mappedKey, options);
        } finally {
          snapshot?.unref();
        }
        try {
          return value === void 0 ? value : valueEncoding.decode(value);
        } catch (err) {
          throw new ModuleError("Could not decode value", {
            code: "LEVEL_DECODE_ERROR",
            cause: err
          });
        }
      }
      async _get(key, options) {
        return void 0;
      }
      getSync(key, options) {
        if (this.status !== "open") {
          throw new ModuleError("Database is not open", {
            code: "LEVEL_DATABASE_NOT_OPEN"
          });
        }
        this._assertValidKey(key);
        if (options == null) {
          const encodedKey2 = this.#keyEncoding.encode(key);
          const mappedKey2 = this.prefixKey(encodedKey2, this.#keyEncoding.format, true);
          const value2 = this._getSync(mappedKey2, this.#defaultOptions.entryFormat);
          try {
            return value2 !== void 0 ? this.#valueEncoding.decode(value2) : void 0;
          } catch (err) {
            throw new ModuleError("Could not decode value", {
              code: "LEVEL_DECODE_ERROR",
              cause: err
            });
          }
        }
        const snapshot = options.snapshot;
        const keyEncoding = this.keyEncoding(options.keyEncoding);
        const valueEncoding = this.valueEncoding(options.valueEncoding);
        const keyFormat = keyEncoding.format;
        const valueFormat = valueEncoding.format;
        if (options.keyEncoding !== keyFormat || options.valueEncoding !== valueFormat) {
          options = { ...options, keyEncoding: keyFormat, valueEncoding: valueFormat };
        }
        const encodedKey = keyEncoding.encode(key);
        const mappedKey = this.prefixKey(encodedKey, keyFormat, true);
        let value;
        snapshot?.ref();
        try {
          value = this._getSync(mappedKey, options);
        } finally {
          snapshot?.unref();
        }
        try {
          return value !== void 0 ? valueEncoding.decode(value) : void 0;
        } catch (err) {
          throw new ModuleError("Could not decode value", {
            code: "LEVEL_DECODE_ERROR",
            cause: err
          });
        }
      }
      _getSync(key, options) {
        throw new ModuleError("Database does not support getSync()", {
          code: "LEVEL_NOT_SUPPORTED"
        });
      }
      async getMany(keys, options) {
        options = getOptions(options, this.#defaultOptions.entry);
        if (this.#status === "opening") {
          return this.deferAsync(() => this.getMany(keys, options));
        }
        this.#assertOpen();
        if (!Array.isArray(keys)) {
          throw new TypeError("The first argument 'keys' must be an array");
        }
        if (keys.length === 0) {
          return [];
        }
        const snapshot = options.snapshot;
        const keyEncoding = this.keyEncoding(options.keyEncoding);
        const valueEncoding = this.valueEncoding(options.valueEncoding);
        const keyFormat = keyEncoding.format;
        const valueFormat = valueEncoding.format;
        if (options === this.#defaultOptions.entry) {
          options = this.#defaultOptions.entryFormat;
        } else if (options.keyEncoding !== keyFormat || options.valueEncoding !== valueFormat) {
          options = { ...options, keyEncoding: keyFormat, valueEncoding: valueFormat };
        }
        const mappedKeys = new Array(keys.length);
        for (let i = 0; i < keys.length; i++) {
          const key = keys[i];
          this._assertValidKey(key);
          mappedKeys[i] = this.prefixKey(keyEncoding.encode(key), keyFormat, true);
        }
        snapshot?.ref();
        let values;
        try {
          values = await this._getMany(mappedKeys, options);
        } finally {
          snapshot?.unref();
        }
        try {
          for (let i = 0; i < values.length; i++) {
            if (values[i] !== void 0) {
              values[i] = valueEncoding.decode(values[i]);
            }
          }
        } catch (err) {
          throw new ModuleError(`Could not decode one or more of ${values.length} value(s)`, {
            code: "LEVEL_DECODE_ERROR",
            cause: err
          });
        }
        return values;
      }
      async _getMany(keys, options) {
        return new Array(keys.length).fill(void 0);
      }
      async has(key, options) {
        options = getOptions(options, this.#defaultOptions.key);
        if (this.#status === "opening") {
          return this.deferAsync(() => this.has(key, options));
        }
        this.#assertOpen();
        this._assertValidKey(key);
        const snapshot = options.snapshot;
        const keyEncoding = this.keyEncoding(options.keyEncoding);
        const keyFormat = keyEncoding.format;
        if (options === this.#defaultOptions.key) {
          options = this.#defaultOptions.keyFormat;
        } else if (options.keyEncoding !== keyFormat) {
          options = { ...options, keyEncoding: keyFormat };
        }
        const encodedKey = keyEncoding.encode(key);
        const mappedKey = this.prefixKey(encodedKey, keyFormat, true);
        snapshot?.ref();
        try {
          return this._has(mappedKey, options);
        } finally {
          snapshot?.unref();
        }
      }
      async _has(key, options) {
        throw new ModuleError("Database does not support has()", {
          code: "LEVEL_NOT_SUPPORTED"
        });
      }
      async hasMany(keys, options) {
        options = getOptions(options, this.#defaultOptions.key);
        if (this.#status === "opening") {
          return this.deferAsync(() => this.hasMany(keys, options));
        }
        this.#assertOpen();
        if (!Array.isArray(keys)) {
          throw new TypeError("The first argument 'keys' must be an array");
        }
        if (keys.length === 0) {
          return [];
        }
        const snapshot = options.snapshot;
        const keyEncoding = this.keyEncoding(options.keyEncoding);
        const keyFormat = keyEncoding.format;
        if (options === this.#defaultOptions.key) {
          options = this.#defaultOptions.keyFormat;
        } else if (options.keyEncoding !== keyFormat) {
          options = { ...options, keyEncoding: keyFormat };
        }
        const mappedKeys = new Array(keys.length);
        for (let i = 0; i < keys.length; i++) {
          const key = keys[i];
          this._assertValidKey(key);
          mappedKeys[i] = this.prefixKey(keyEncoding.encode(key), keyFormat, true);
        }
        snapshot?.ref();
        try {
          return this._hasMany(mappedKeys, options);
        } finally {
          snapshot?.unref();
        }
      }
      async _hasMany(keys, options) {
        throw new ModuleError("Database does not support hasMany()", {
          code: "LEVEL_NOT_SUPPORTED"
        });
      }
      async put(key, value, options) {
        if (!this.hooks.prewrite.noop) {
          return this.batch([{ type: "put", key, value }], options);
        }
        options = getOptions(options, this.#defaultOptions.entry);
        if (this.#status === "opening") {
          return this.deferAsync(() => this.put(key, value, options));
        }
        this.#assertOpen();
        this._assertValidKey(key);
        this._assertValidValue(value);
        const keyEncoding = this.keyEncoding(options.keyEncoding);
        const valueEncoding = this.valueEncoding(options.valueEncoding);
        const keyFormat = keyEncoding.format;
        const valueFormat = valueEncoding.format;
        const enableWriteEvent = this.#eventMonitor.write;
        const original = options;
        if (options === this.#defaultOptions.entry) {
          options = this.#defaultOptions.entryFormat;
        } else if (options.keyEncoding !== keyFormat || options.valueEncoding !== valueFormat) {
          options = { ...options, keyEncoding: keyFormat, valueEncoding: valueFormat };
        }
        const encodedKey = keyEncoding.encode(key);
        const prefixedKey = this.prefixKey(encodedKey, keyFormat, true);
        const encodedValue = valueEncoding.encode(value);
        await this._put(prefixedKey, encodedValue, options);
        if (enableWriteEvent) {
          const op = {
            ...original,
            type: "put",
            key,
            value,
            keyEncoding,
            valueEncoding,
            encodedKey,
            encodedValue
          };
          this.emit("write", [op]);
        }
      }
      async _put(key, value, options) {
      }
      async del(key, options) {
        if (!this.hooks.prewrite.noop) {
          return this.batch([{ type: "del", key }], options);
        }
        options = getOptions(options, this.#defaultOptions.key);
        if (this.#status === "opening") {
          return this.deferAsync(() => this.del(key, options));
        }
        this.#assertOpen();
        this._assertValidKey(key);
        const keyEncoding = this.keyEncoding(options.keyEncoding);
        const keyFormat = keyEncoding.format;
        const enableWriteEvent = this.#eventMonitor.write;
        const original = options;
        if (options === this.#defaultOptions.key) {
          options = this.#defaultOptions.keyFormat;
        } else if (options.keyEncoding !== keyFormat) {
          options = { ...options, keyEncoding: keyFormat };
        }
        const encodedKey = keyEncoding.encode(key);
        const prefixedKey = this.prefixKey(encodedKey, keyFormat, true);
        await this._del(prefixedKey, options);
        if (enableWriteEvent) {
          const op = {
            ...original,
            type: "del",
            key,
            keyEncoding,
            encodedKey
          };
          this.emit("write", [op]);
        }
      }
      async _del(key, options) {
      }
      // TODO (future): add way for implementations to declare which options are for the
      // whole batch rather than defaults for individual operations. E.g. the sync option
      // of classic-level, that should not be copied to individual operations.
      batch(operations, options) {
        if (!arguments.length) {
          this.#assertOpen();
          return this._chainedBatch();
        }
        options = getOptions(options, this.#defaultOptions.empty);
        return this.#arrayBatch(operations, options);
      }
      // Wrapped for async error handling
      async #arrayBatch(operations, options) {
        if (this.#status === "opening") {
          return this.deferAsync(() => this.#arrayBatch(operations, options));
        }
        this.#assertOpen();
        if (!Array.isArray(operations)) {
          throw new TypeError("The first argument 'operations' must be an array");
        }
        if (operations.length === 0) {
          return;
        }
        const length = operations.length;
        const enablePrewriteHook = !this.hooks.prewrite.noop;
        const enableWriteEvent = this.#eventMonitor.write;
        const publicOperations = enableWriteEvent ? new Array(length) : null;
        const privateOperations = new Array(length);
        const prewriteBatch = enablePrewriteHook ? new PrewriteBatch(this, privateOperations, publicOperations) : null;
        for (let i = 0; i < length; i++) {
          const op = { ...options, ...operations[i] };
          const isPut = op.type === "put";
          const delegated = op.sublevel != null;
          const db = delegated ? op.sublevel : this;
          db._assertValidKey(op.key);
          op.keyEncoding = db.keyEncoding(op.keyEncoding);
          if (isPut) {
            db._assertValidValue(op.value);
            op.valueEncoding = db.valueEncoding(op.valueEncoding);
          } else if (op.type !== "del") {
            throw new TypeError("A batch operation must have a type property that is 'put' or 'del'");
          }
          if (enablePrewriteHook) {
            try {
              this.hooks.prewrite.run(op, prewriteBatch);
              op.keyEncoding = db.keyEncoding(op.keyEncoding);
              if (isPut) op.valueEncoding = db.valueEncoding(op.valueEncoding);
            } catch (err) {
              throw new ModuleError("The prewrite hook failed on batch()", {
                code: "LEVEL_HOOK_ERROR",
                cause: err
              });
            }
          }
          const keyEncoding = op.keyEncoding;
          const preencodedKey = keyEncoding.encode(op.key);
          const keyFormat = keyEncoding.format;
          const siblings = delegated && !isDescendant(op.sublevel, this) && op.sublevel !== this;
          const encodedKey = delegated && !siblings ? prefixDescendantKey(preencodedKey, keyFormat, db, this) : preencodedKey;
          if (delegated && !siblings) {
            op.sublevel = null;
          }
          let publicOperation = null;
          if (enableWriteEvent && !siblings) {
            publicOperation = { ...op };
            publicOperation.encodedKey = encodedKey;
            if (delegated) {
              publicOperation.key = encodedKey;
              publicOperation.keyEncoding = this.keyEncoding(keyFormat);
            }
            publicOperations[i] = publicOperation;
          }
          op.key = siblings ? encodedKey : this.prefixKey(encodedKey, keyFormat, true);
          op.keyEncoding = keyFormat;
          if (isPut) {
            const valueEncoding = op.valueEncoding;
            const encodedValue = valueEncoding.encode(op.value);
            const valueFormat = valueEncoding.format;
            op.value = encodedValue;
            op.valueEncoding = valueFormat;
            if (enableWriteEvent && !siblings) {
              publicOperation.encodedValue = encodedValue;
              if (delegated) {
                publicOperation.value = encodedValue;
                publicOperation.valueEncoding = this.valueEncoding(valueFormat);
              }
            }
          }
          privateOperations[i] = op;
        }
        await this._batch(privateOperations, options);
        if (enableWriteEvent) {
          this.emit("write", publicOperations);
        }
      }
      async _batch(operations, options) {
      }
      sublevel(name, options) {
        const xopts = AbstractSublevel.defaults(options);
        const sublevel = this._sublevel(name, xopts);
        if (!this.hooks.newsub.noop) {
          try {
            this.hooks.newsub.run(sublevel, xopts);
          } catch (err) {
            throw new ModuleError("The newsub hook failed on sublevel()", {
              code: "LEVEL_HOOK_ERROR",
              cause: err
            });
          }
        }
        return sublevel;
      }
      _sublevel(name, options) {
        return new AbstractSublevel(this, name, options);
      }
      prefixKey(key, keyFormat, local) {
        return key;
      }
      async clear(options) {
        options = getOptions(options, this.#defaultOptions.empty);
        if (this.#status === "opening") {
          return this.deferAsync(() => this.clear(options));
        }
        this.#assertOpen();
        const original = options;
        const keyEncoding = this.keyEncoding(options.keyEncoding);
        const snapshot = options.snapshot;
        options = rangeOptions(options, keyEncoding);
        options.keyEncoding = keyEncoding.format;
        if (options.limit !== 0) {
          snapshot?.ref();
          try {
            await this._clear(options);
          } finally {
            snapshot?.unref();
          }
          this.emit("clear", original);
        }
      }
      async _clear(options) {
      }
      iterator(options) {
        const keyEncoding = this.keyEncoding(options?.keyEncoding);
        const valueEncoding = this.valueEncoding(options?.valueEncoding);
        options = rangeOptions(options, keyEncoding);
        options.keys = options.keys !== false;
        options.values = options.values !== false;
        options[AbstractIterator.keyEncoding] = keyEncoding;
        options[AbstractIterator.valueEncoding] = valueEncoding;
        options.keyEncoding = keyEncoding.format;
        options.valueEncoding = valueEncoding.format;
        if (this.#status === "opening") {
          return new DeferredIterator(this, options);
        }
        this.#assertOpen();
        return this._iterator(options);
      }
      _iterator(options) {
        return new AbstractIterator(this, options);
      }
      keys(options) {
        const keyEncoding = this.keyEncoding(options?.keyEncoding);
        const valueEncoding = this.valueEncoding(options?.valueEncoding);
        options = rangeOptions(options, keyEncoding);
        options[AbstractIterator.keyEncoding] = keyEncoding;
        options[AbstractIterator.valueEncoding] = valueEncoding;
        options.keyEncoding = keyEncoding.format;
        options.valueEncoding = valueEncoding.format;
        if (this.#status === "opening") {
          return new DeferredKeyIterator(this, options);
        }
        this.#assertOpen();
        return this._keys(options);
      }
      _keys(options) {
        return new DefaultKeyIterator(this, options);
      }
      values(options) {
        const keyEncoding = this.keyEncoding(options?.keyEncoding);
        const valueEncoding = this.valueEncoding(options?.valueEncoding);
        options = rangeOptions(options, keyEncoding);
        options[AbstractIterator.keyEncoding] = keyEncoding;
        options[AbstractIterator.valueEncoding] = valueEncoding;
        options.keyEncoding = keyEncoding.format;
        options.valueEncoding = valueEncoding.format;
        if (this.#status === "opening") {
          return new DeferredValueIterator(this, options);
        }
        this.#assertOpen();
        return this._values(options);
      }
      _values(options) {
        return new DefaultValueIterator(this, options);
      }
      snapshot(options) {
        this.#assertOpen();
        if (typeof options !== "object" || options === null) {
          options = this.#defaultOptions.owner;
        } else if (options.owner == null) {
          options = { ...options, owner: this };
        }
        return this._snapshot(options);
      }
      _snapshot(options) {
        throw new ModuleError("Database does not support explicit snapshots", {
          code: "LEVEL_NOT_SUPPORTED"
        });
      }
      defer(fn, options) {
        if (typeof fn !== "function") {
          throw new TypeError("The first argument must be a function");
        }
        this.#queue.add(function(abortError) {
          if (!abortError) fn();
        }, options);
      }
      deferAsync(fn, options) {
        if (typeof fn !== "function") {
          throw new TypeError("The first argument must be a function");
        }
        return new Promise((resolve, reject) => {
          this.#queue.add(function(abortError) {
            if (abortError) reject(abortError);
            else fn().then(resolve, reject);
          }, options);
        });
      }
      attachResource(resource) {
        if (typeof resource !== "object" || resource === null || typeof resource.close !== "function") {
          throw new TypeError("The first argument must be a resource object");
        }
        this.#resources.add(resource);
      }
      detachResource(resource) {
        this.#resources.delete(resource);
      }
      _chainedBatch() {
        return new DefaultChainedBatch(this);
      }
      _assertValidKey(key) {
        if (key === null || key === void 0) {
          throw new ModuleError("Key cannot be null or undefined", {
            code: "LEVEL_INVALID_KEY"
          });
        }
      }
      _assertValidValue(value) {
        if (value === null || value === void 0) {
          throw new ModuleError("Value cannot be null or undefined", {
            code: "LEVEL_INVALID_VALUE"
          });
        }
      }
      #assertOpen() {
        if (this.#status !== "open") {
          throw new ModuleError("Database is not open", {
            code: "LEVEL_DATABASE_NOT_OPEN"
          });
        }
      }
      #assertUnlocked() {
        if (this.#statusLocked) {
          throw new ModuleError("Database status is locked", {
            code: "LEVEL_STATUS_LOCKED"
          });
        }
      }
    };
    var { AbstractSublevel } = require_abstract_sublevel()({ AbstractLevel });
    exports.AbstractLevel = AbstractLevel;
    exports.AbstractSublevel = AbstractSublevel;
    if (typeof Symbol.asyncDispose === "symbol") {
      AbstractLevel.prototype[Symbol.asyncDispose] = async function() {
        return this.close();
      };
    }
    var formats = function(db) {
      return Object.keys(db.supports.encodings).filter((k) => !!db.supports.encodings[k]);
    };
    var closeResource = function(resource) {
      return resource.close();
    };
    var convertRejection = function(reason) {
      if (reason instanceof Error) {
        return reason;
      }
      if (Object.prototype.toString.call(reason) === "[object Error]") {
        return reason;
      }
      const hint = reason === null ? "null" : typeof reason;
      const msg = `Promise rejection reason must be an Error, received ${hint}`;
      return new TypeError(msg);
    };
    var NotOpenError = class extends ModuleError {
      constructor(cause) {
        super("Database failed to open", {
          code: "LEVEL_DATABASE_NOT_OPEN",
          cause
        });
      }
    };
    var NotClosedError = class extends ModuleError {
      constructor(cause) {
        super("Database failed to close", {
          code: "LEVEL_DATABASE_NOT_CLOSED",
          cause
        });
      }
    };
  }
});

// ../node_modules/abstract-level/abstract-snapshot.js
var require_abstract_snapshot = __commonJS({
  "../node_modules/abstract-level/abstract-snapshot.js"(exports) {
    "use strict";
    init_shim();
    var ModuleError = require_module_error();
    var { noop } = require_common();
    var AbstractSnapshot = class {
      #open = true;
      #referenceCount = 0;
      #pendingClose = null;
      #closePromise = null;
      #owner;
      constructor(options) {
        const owner = options.owner;
        if (typeof owner !== "object" || owner === null) {
          const hint = owner === null ? "null" : typeof owner;
          throw new TypeError(`Owner must be an abstract-level database, received ${hint}`);
        }
        this.#owner = owner;
        this.#owner.attachResource(this);
      }
      ref() {
        if (!this.#open) {
          throw new ModuleError("Snapshot is not open: cannot use snapshot after close()", {
            code: "LEVEL_SNAPSHOT_NOT_OPEN"
          });
        }
        this.#referenceCount++;
      }
      unref() {
        if (--this.#referenceCount === 0) {
          this.#pendingClose?.();
        }
      }
      async close() {
        if (this.#closePromise !== null) {
          return this.#closePromise.catch(noop);
        }
        this.#open = false;
        this.#closePromise = new Promise((resolve, reject) => {
          this.#pendingClose = () => {
            this.#pendingClose = null;
            privateClose(this, this.#owner).then(resolve, reject);
          };
        });
        if (this.#referenceCount === 0) {
          this.#pendingClose();
        }
        return this.#closePromise;
      }
      async _close() {
      }
    };
    if (typeof Symbol.asyncDispose === "symbol") {
      AbstractSnapshot.prototype[Symbol.asyncDispose] = async function() {
        return this.close();
      };
    }
    var privateClose = async function(snapshot, owner) {
      await snapshot._close();
      owner.detachResource(snapshot);
    };
    exports.AbstractSnapshot = AbstractSnapshot;
  }
});

// ../node_modules/abstract-level/index.js
var require_abstract_level2 = __commonJS({
  "../node_modules/abstract-level/index.js"(exports) {
    "use strict";
    init_shim();
    exports.AbstractLevel = require_abstract_level().AbstractLevel;
    exports.AbstractSublevel = require_abstract_level().AbstractSublevel;
    exports.AbstractIterator = require_abstract_iterator().AbstractIterator;
    exports.AbstractKeyIterator = require_abstract_iterator().AbstractKeyIterator;
    exports.AbstractValueIterator = require_abstract_iterator().AbstractValueIterator;
    exports.AbstractChainedBatch = require_abstract_chained_batch().AbstractChainedBatch;
    exports.AbstractSnapshot = require_abstract_snapshot().AbstractSnapshot;
  }
});

// ../node_modules/browser-level/util/key-range.js
var require_key_range = __commonJS({
  "../node_modules/browser-level/util/key-range.js"(exports, module2) {
    "use strict";
    init_shim();
    module2.exports = function createKeyRange(options) {
      const lower = options.gte !== void 0 ? options.gte : options.gt !== void 0 ? options.gt : void 0;
      const upper = options.lte !== void 0 ? options.lte : options.lt !== void 0 ? options.lt : void 0;
      const lowerExclusive = options.gte === void 0;
      const upperExclusive = options.lte === void 0;
      if (lower !== void 0 && upper !== void 0) {
        return IDBKeyRange.bound(lower, upper, lowerExclusive, upperExclusive);
      } else if (lower !== void 0) {
        return IDBKeyRange.lowerBound(lower, lowerExclusive);
      } else if (upper !== void 0) {
        return IDBKeyRange.upperBound(upper, upperExclusive);
      } else {
        return null;
      }
    };
  }
});

// ../node_modules/browser-level/util/deserialize.js
var require_deserialize = __commonJS({
  "../node_modules/browser-level/util/deserialize.js"(exports, module2) {
    "use strict";
    init_shim();
    var textEncoder = new TextEncoder();
    module2.exports = function(data) {
      if (data === void 0) {
        return data;
      } else if (data instanceof Uint8Array) {
        return data;
      } else if (data instanceof ArrayBuffer) {
        return new Uint8Array(data);
      } else {
        return textEncoder.encode(data);
      }
    };
  }
});

// ../node_modules/browser-level/iterator.js
var require_iterator = __commonJS({
  "../node_modules/browser-level/iterator.js"(exports) {
    "use strict";
    init_shim();
    var { AbstractIterator } = require_abstract_level2();
    var createKeyRange = require_key_range();
    var deserialize2 = require_deserialize();
    var kCache = /* @__PURE__ */ Symbol("cache");
    var kFinished = /* @__PURE__ */ Symbol("finished");
    var kOptions = /* @__PURE__ */ Symbol("options");
    var kCurrentOptions = /* @__PURE__ */ Symbol("currentOptions");
    var kPosition = /* @__PURE__ */ Symbol("position");
    var kLocation = /* @__PURE__ */ Symbol("location");
    var kFirst = /* @__PURE__ */ Symbol("first");
    var emptyOptions = {};
    var Iterator = class extends AbstractIterator {
      constructor(db, location, options) {
        super(db, options);
        this[kCache] = [];
        this[kFinished] = this.limit === 0;
        this[kOptions] = options;
        this[kCurrentOptions] = { ...options };
        this[kPosition] = void 0;
        this[kLocation] = location;
        this[kFirst] = true;
      }
      // Note: if called by _all() then size can be Infinity. This is an internal
      // detail; by design AbstractIterator.nextv() does not support Infinity.
      async _nextv(size, options) {
        this[kFirst] = false;
        if (this[kFinished]) {
          return [];
        }
        if (this[kCache].length > 0) {
          size = Math.min(size, this[kCache].length);
          return this[kCache].splice(0, size);
        }
        if (this[kPosition] !== void 0) {
          if (this[kOptions].reverse) {
            this[kCurrentOptions].lt = this[kPosition];
            this[kCurrentOptions].lte = void 0;
          } else {
            this[kCurrentOptions].gt = this[kPosition];
            this[kCurrentOptions].gte = void 0;
          }
        }
        let keyRange;
        try {
          keyRange = createKeyRange(this[kCurrentOptions]);
        } catch (_) {
          this[kFinished] = true;
          return [];
        }
        const transaction = this.db.db.transaction([this[kLocation]], "readonly");
        const store = transaction.objectStore(this[kLocation]);
        const entries = [];
        const promise = new Promise(function(resolve, reject) {
          transaction.onabort = () => {
            reject(transaction.error || new Error("aborted by user"));
          };
          transaction.oncomplete = () => {
            resolve(entries);
          };
        });
        if (!this[kOptions].reverse) {
          let keys;
          let values;
          const complete = () => {
            if (keys === void 0 || values === void 0) return;
            const length = Math.max(keys.length, values.length);
            if (length === 0 || size === Infinity) {
              this[kFinished] = true;
            } else {
              this[kPosition] = keys[length - 1];
            }
            entries.length = length;
            for (let i = 0; i < length; i++) {
              const key = keys[i];
              const value = values[i];
              entries[i] = [
                this[kOptions].keys ? deserialize2(key) : void 0,
                this[kOptions].values ? deserialize2(value) : void 0
              ];
            }
            maybeCommit(transaction);
          };
          if (this[kOptions].keys || size < Infinity) {
            store.getAllKeys(keyRange, size < Infinity ? size : void 0).onsuccess = (ev) => {
              keys = ev.target.result;
              complete();
            };
          } else {
            keys = [];
            complete();
          }
          if (this[kOptions].values) {
            store.getAll(keyRange, size < Infinity ? size : void 0).onsuccess = (ev) => {
              values = ev.target.result;
              complete();
            };
          } else {
            values = [];
            complete();
          }
        } else {
          const method = !this[kOptions].values && store.openKeyCursor ? "openKeyCursor" : "openCursor";
          store[method](keyRange, "prev").onsuccess = (ev) => {
            const cursor = ev.target.result;
            if (cursor) {
              const { key, value } = cursor;
              this[kPosition] = key;
              entries.push([
                this[kOptions].keys && key !== void 0 ? deserialize2(key) : void 0,
                this[kOptions].values && value !== void 0 ? deserialize2(value) : void 0
              ]);
              if (entries.length < size) {
                cursor.continue();
              } else {
                maybeCommit(transaction);
              }
            } else {
              this[kFinished] = true;
            }
          };
        }
        return promise;
      }
      async _next() {
        if (this[kCache].length > 0) {
          return this[kCache].shift();
        }
        if (!this[kFinished]) {
          let size = Math.min(100, this.limit - this.count);
          if (this[kFirst]) {
            this[kFirst] = false;
            size = 1;
          }
          this[kCache] = await this._nextv(size, emptyOptions);
          return this[kCache].shift();
        }
      }
      async _all(options) {
        this[kFirst] = false;
        const cache = this[kCache].splice(0, this[kCache].length);
        const size = this.limit - this.count - cache.length;
        if (size <= 0) {
          return cache;
        }
        let entries = await this._nextv(size, emptyOptions);
        if (cache.length > 0) entries = cache.concat(entries);
        return entries;
      }
      _seek(target, options) {
        this[kFirst] = true;
        this[kCache] = [];
        this[kFinished] = false;
        this[kPosition] = void 0;
        this[kCurrentOptions] = { ...this[kOptions] };
        let keyRange;
        try {
          keyRange = createKeyRange(this[kOptions]);
        } catch (_) {
          this[kFinished] = true;
          return;
        }
        if (keyRange !== null && !keyRange.includes(target)) {
          this[kFinished] = true;
        } else if (this[kOptions].reverse) {
          this[kCurrentOptions].lte = target;
        } else {
          this[kCurrentOptions].gte = target;
        }
      }
    };
    exports.Iterator = Iterator;
    function maybeCommit(transaction) {
      if (typeof transaction.commit === "function") {
        transaction.commit();
      }
    }
  }
});

// ../node_modules/browser-level/util/clear.js
var require_clear = __commonJS({
  "../node_modules/browser-level/util/clear.js"(exports, module2) {
    "use strict";
    init_shim();
    module2.exports = async function clear(db, location, keyRange, options) {
      if (options.limit === 0) return;
      const transaction = db.db.transaction([location], "readwrite");
      const store = transaction.objectStore(location);
      let count = 0;
      const promise = new Promise(function(resolve, reject) {
        transaction.oncomplete = resolve;
        transaction.onabort = function() {
          reject(transaction.error || new Error("aborted by user"));
        };
      });
      const method = store.openKeyCursor ? "openKeyCursor" : "openCursor";
      const direction = options.reverse ? "prev" : "next";
      store[method](keyRange, direction).onsuccess = function(ev) {
        const cursor = ev.target.result;
        if (cursor) {
          store.delete(cursor.key).onsuccess = function() {
            if (options.limit <= 0 || ++count < options.limit) {
              cursor.continue();
            }
          };
        }
      };
      return promise;
    };
  }
});

// ../node_modules/browser-level/index.js
var require_browser_level = __commonJS({
  "../node_modules/browser-level/index.js"(exports) {
    "use strict";
    init_shim();
    var { AbstractLevel } = require_abstract_level2();
    var { Iterator } = require_iterator();
    var deserialize2 = require_deserialize();
    var clear = require_clear();
    var createKeyRange = require_key_range();
    var DEFAULT_PREFIX = "level-js-";
    var kIDB = /* @__PURE__ */ Symbol("idb");
    var kNamePrefix = /* @__PURE__ */ Symbol("namePrefix");
    var kLocation = /* @__PURE__ */ Symbol("location");
    var kVersion = /* @__PURE__ */ Symbol("version");
    var kStore = /* @__PURE__ */ Symbol("store");
    var kOnComplete = /* @__PURE__ */ Symbol("onComplete");
    var BrowserLevel = class extends AbstractLevel {
      constructor(location, options) {
        const { prefix, version, ...forward } = options || {};
        super({
          encodings: { view: true },
          snapshots: false,
          createIfMissing: false,
          errorIfExists: false,
          seek: true,
          has: true,
          getSync: false
        }, forward);
        if (typeof location !== "string" || location === "") {
          throw new TypeError("The first argument 'location' must be a non-empty string");
        }
        this[kLocation] = location;
        this[kNamePrefix] = prefix == null ? DEFAULT_PREFIX : prefix;
        this[kVersion] = parseInt(version || 1, 10);
        this[kIDB] = null;
      }
      get location() {
        return this[kLocation];
      }
      get namePrefix() {
        return this[kNamePrefix];
      }
      get version() {
        return this[kVersion];
      }
      // Exposed for backwards compat and unit tests
      get db() {
        return this[kIDB];
      }
      get type() {
        return "browser-level";
      }
      async _open(options) {
        const request = indexedDB.open(this[kNamePrefix] + this[kLocation], this[kVersion]);
        request.onupgradeneeded = (ev) => {
          const db = ev.target.result;
          if (!db.objectStoreNames.contains(this[kLocation])) {
            db.createObjectStore(this[kLocation]);
          }
        };
        return new Promise((resolve, reject) => {
          request.onerror = function() {
            reject(request.error || new Error("unknown error"));
          };
          request.onsuccess = () => {
            this[kIDB] = request.result;
            resolve();
          };
        });
      }
      [kStore](mode) {
        const transaction = this[kIDB].transaction([this[kLocation]], mode);
        return transaction.objectStore(this[kLocation]);
      }
      [kOnComplete](request) {
        const transaction = request.transaction;
        return new Promise(function(resolve, reject) {
          transaction.onabort = function() {
            reject(transaction.error || new Error("aborted by user"));
          };
          transaction.oncomplete = function() {
            resolve(request.result);
          };
        });
      }
      async _get(key, options) {
        const store = this[kStore]("readonly");
        const request = store.get(key);
        const value = await this[kOnComplete](request);
        return deserialize2(value);
      }
      async _getMany(keys, options) {
        const store = this[kStore]("readonly");
        const iterator = keys.values();
        const n = Math.min(16, keys.length);
        const bees = new Array(n);
        const values = new Array(keys.length);
        let keyIndex = 0;
        let abort = false;
        const bee = async function() {
          try {
            for (const key of iterator) {
              if (abort) break;
              const valueIndex = keyIndex++;
              const request = store.get(key);
              await new Promise(function(resolve, reject) {
                request.onsuccess = () => {
                  values[valueIndex] = deserialize2(request.result);
                  resolve();
                };
                request.onerror = (ev) => {
                  ev.stopPropagation();
                  reject(request.error);
                };
              });
            }
          } catch (err) {
            abort = true;
            throw err;
          }
        };
        for (let i = 0; i < n; i++) {
          bees[i] = bee();
        }
        await Promise.allSettled(bees);
        return values;
      }
      async _has(key, options) {
        const store = this[kStore]("readonly");
        const request = store.count(key);
        const count = await this[kOnComplete](request);
        return count === 1;
      }
      async _hasMany(keys, options) {
        const store = this[kStore]("readonly");
        const iterator = keys.values();
        const n = Math.min(16, keys.length);
        const bees = new Array(n);
        const results = new Array(keys.length);
        let keyIndex = 0;
        let abort = false;
        const bee = async function() {
          try {
            for (const key of iterator) {
              if (abort) break;
              const resultIndex = keyIndex++;
              const request = store.count(key);
              await new Promise(function(resolve, reject) {
                request.onsuccess = () => {
                  results[resultIndex] = request.result === 1;
                  resolve();
                };
                request.onerror = (ev) => {
                  ev.stopPropagation();
                  reject(request.error);
                };
              });
            }
          } catch (err) {
            abort = true;
            throw err;
          }
        };
        for (let i = 0; i < n; i++) {
          bees[i] = bee();
        }
        await Promise.allSettled(bees);
        return results;
      }
      async _del(key, options) {
        const store = this[kStore]("readwrite");
        const request = store.delete(key);
        return this[kOnComplete](request);
      }
      async _put(key, value, options) {
        const store = this[kStore]("readwrite");
        const request = store.put(value, key);
        return this[kOnComplete](request);
      }
      // TODO: implement key and value iterators
      _iterator(options) {
        return new Iterator(this, this[kLocation], options);
      }
      async _batch(operations, options) {
        const store = this[kStore]("readwrite");
        const transaction = store.transaction;
        let index = 0;
        let error;
        const promise = new Promise(function(resolve, reject) {
          transaction.onabort = function() {
            reject(error || transaction.error || new Error("aborted by user"));
          };
          transaction.oncomplete = resolve;
        });
        function loop() {
          const op = operations[index++];
          const key = op.key;
          let req;
          try {
            req = op.type === "del" ? store.delete(key) : store.put(op.value, key);
          } catch (err) {
            error = err;
            transaction.abort();
            return;
          }
          if (index < operations.length) {
            req.onsuccess = loop;
          } else if (typeof transaction.commit === "function") {
            transaction.commit();
          }
        }
        loop();
        return promise;
      }
      async _clear(options) {
        let keyRange;
        try {
          keyRange = createKeyRange(options);
        } catch (e) {
          return;
        }
        if (options.limit >= 0) {
          return clear(this, this[kLocation], keyRange, options);
        }
        const store = this[kStore]("readwrite");
        const request = keyRange ? store.delete(keyRange) : store.clear();
        return this[kOnComplete](request);
      }
      async _close() {
        this[kIDB].close();
      }
    };
    BrowserLevel.destroy = async function(location, prefix) {
      if (prefix == null) {
        prefix = DEFAULT_PREFIX;
      }
      const request = indexedDB.deleteDatabase(prefix + location);
      return new Promise(function(resolve, reject) {
        request.onsuccess = resolve;
        request.onerror = reject;
      });
    };
    exports.BrowserLevel = BrowserLevel;
  }
});

// ../node_modules/level/browser.js
var require_browser2 = __commonJS({
  "../node_modules/level/browser.js"(exports) {
    init_shim();
    exports.Level = require_browser_level().BrowserLevel;
  }
});

// ../node_modules/superjson/dist/double-indexed-kv.js
var DoubleIndexedKV;
var init_double_indexed_kv = __esm({
  "../node_modules/superjson/dist/double-indexed-kv.js"() {
    init_shim();
    DoubleIndexedKV = class {
      constructor() {
        this.keyToValue = /* @__PURE__ */ new Map();
        this.valueToKey = /* @__PURE__ */ new Map();
      }
      set(key, value) {
        this.keyToValue.set(key, value);
        this.valueToKey.set(value, key);
      }
      getByKey(key) {
        return this.keyToValue.get(key);
      }
      getByValue(value) {
        return this.valueToKey.get(value);
      }
      clear() {
        this.keyToValue.clear();
        this.valueToKey.clear();
      }
    };
  }
});

// ../node_modules/superjson/dist/registry.js
var Registry;
var init_registry = __esm({
  "../node_modules/superjson/dist/registry.js"() {
    init_shim();
    init_double_indexed_kv();
    Registry = class {
      constructor(generateIdentifier) {
        this.generateIdentifier = generateIdentifier;
        this.kv = new DoubleIndexedKV();
      }
      register(value, identifier) {
        if (this.kv.getByValue(value)) {
          return;
        }
        if (!identifier) {
          identifier = this.generateIdentifier(value);
        }
        this.kv.set(identifier, value);
      }
      clear() {
        this.kv.clear();
      }
      get size() {
        return this.kv.valueToKey.size;
      }
      getIdentifier(value) {
        return this.kv.getByValue(value);
      }
      getValue(identifier) {
        return this.kv.getByKey(identifier);
      }
    };
  }
});

// ../node_modules/superjson/dist/class-registry.js
var ClassRegistry;
var init_class_registry = __esm({
  "../node_modules/superjson/dist/class-registry.js"() {
    init_shim();
    init_registry();
    ClassRegistry = class extends Registry {
      constructor() {
        super((c) => c.name);
        this.classToAllowedProps = /* @__PURE__ */ new Map();
      }
      register(value, options) {
        if (typeof options === "object") {
          if (options.allowProps) {
            this.classToAllowedProps.set(value, options.allowProps);
          }
          super.register(value, options.identifier);
        } else {
          super.register(value, options);
        }
      }
      getAllowedProps(value) {
        return this.classToAllowedProps.get(value);
      }
    };
  }
});

// ../node_modules/superjson/dist/custom-transformer-registry.js
var CustomTransformerRegistry;
var init_custom_transformer_registry = __esm({
  "../node_modules/superjson/dist/custom-transformer-registry.js"() {
    init_shim();
    CustomTransformerRegistry = class {
      constructor() {
        this.transfomers = {};
        this.ordered = [];
      }
      register(transformer) {
        this.transfomers[transformer.name] = transformer;
        this.ordered = Object.values(this.transfomers);
      }
      get size() {
        return this.ordered.length;
      }
      findApplicable(v) {
        const transformers = this.ordered;
        for (let i = 0; i < transformers.length; i++) {
          if (transformers[i].isApplicable(v)) {
            return transformers[i];
          }
        }
        return void 0;
      }
      findByName(name) {
        return this.transfomers[name];
      }
    };
  }
});

// ../node_modules/superjson/dist/is.js
var isUndefined, isPlainObject, isEmptyObject, isArray, isRegExp, isMap, isSet, hasSymbolTag, isSymbol, isDate, isError, isNaNValue, isPrimitive, isBigint, isInfinite, isTypedArray, isURL;
var init_is = __esm({
  "../node_modules/superjson/dist/is.js"() {
    init_shim();
    isUndefined = (payload) => typeof payload === "undefined";
    isPlainObject = (payload) => {
      if (typeof payload !== "object" || payload === null)
        return false;
      if (payload === Object.prototype)
        return false;
      const prototype = Object.getPrototypeOf(payload);
      return prototype === null || prototype === Object.prototype;
    };
    isEmptyObject = (payload) => isPlainObject(payload) && Object.keys(payload).length === 0;
    isArray = (payload) => Array.isArray(payload);
    isRegExp = (payload) => payload instanceof RegExp;
    isMap = (payload) => payload instanceof Map;
    isSet = (payload) => payload instanceof Set;
    hasSymbolTag = (payload) => (typeof payload === "object" && payload !== null || typeof payload === "function") && payload[Symbol.toStringTag] === "Symbol";
    isSymbol = (payload) => typeof payload === "symbol" || hasSymbolTag(payload);
    isDate = (payload) => payload instanceof Date && !isNaN(payload.valueOf());
    isError = (payload) => payload instanceof Error;
    isNaNValue = (payload) => typeof payload === "number" && isNaN(payload);
    isPrimitive = (payload) => {
      switch (typeof payload) {
        case "boolean":
        case "string":
        case "undefined":
        case "symbol":
          return true;
        case "number":
          return !isNaN(payload);
        case "object":
          return payload === null || hasSymbolTag(payload);
        case "function":
          return hasSymbolTag(payload);
        default:
          return false;
      }
    };
    isBigint = (payload) => typeof payload === "bigint";
    isInfinite = (payload) => payload === Infinity || payload === -Infinity;
    isTypedArray = (payload) => ArrayBuffer.isView(payload) && !(payload instanceof DataView);
    isURL = (payload) => typeof URL !== "undefined" && payload instanceof URL;
  }
});

// ../node_modules/superjson/dist/pathstringifier.js
var escapeKey, stringifyPath, splitOnDots, parsePath;
var init_pathstringifier = __esm({
  "../node_modules/superjson/dist/pathstringifier.js"() {
    init_shim();
    escapeKey = (key) => key.indexOf("\\") === -1 && key.indexOf(".") === -1 ? key : key.replace(/\\/g, "\\\\").replace(/\./g, "\\.");
    stringifyPath = (path) => path.map(String).map(escapeKey).join(".");
    splitOnDots = (string) => {
      const result = [];
      let start = 0;
      for (; ; ) {
        const dot = string.indexOf(".", start);
        if (dot === -1) {
          result.push(start === 0 ? string : string.slice(start));
          return result;
        }
        result.push(string.slice(start, dot));
        start = dot + 1;
      }
    };
    parsePath = (string, legacyPaths) => {
      if (typeof string === "string" && string.indexOf("\\") === -1) {
        return splitOnDots(string);
      }
      const result = [];
      let segment = "";
      for (let i = 0; i < string.length; i++) {
        let char = string.charAt(i);
        if (!legacyPaths && char === "\\") {
          const escaped = string.charAt(i + 1);
          if (escaped === "\\") {
            segment += "\\";
            i++;
            continue;
          } else if (escaped !== ".") {
            throw Error("invalid path");
          }
        }
        const isEscapedDot = char === "\\" && string.charAt(i + 1) === ".";
        if (isEscapedDot) {
          segment += ".";
          i++;
          continue;
        }
        const isEndOfSegment = char === ".";
        if (isEndOfSegment) {
          result.push(segment);
          segment = "";
          continue;
        }
        segment += char;
      }
      const lastSegment = segment;
      result.push(lastSegment);
      return result;
    };
  }
});

// ../node_modules/superjson/dist/date.js
function toISOString(date) {
  const year = date.getUTCFullYear();
  if (year < 1e3 || year > 9999) {
    return date.toISOString();
  }
  return year + "-" + pad2(date.getUTCMonth() + 1) + "-" + pad2(date.getUTCDate()) + "T" + pad2(date.getUTCHours()) + ":" + pad2(date.getUTCMinutes()) + ":" + pad2(date.getUTCSeconds()) + "." + pad3(date.getUTCMilliseconds()) + "Z";
}
function parseISOString(value) {
  if (typeof value === "string" && value.length === 24 && value.charCodeAt(4) === 45 && value.charCodeAt(7) === 45 && value.charCodeAt(10) === 84 && value.charCodeAt(13) === 58 && value.charCodeAt(16) === 58 && value.charCodeAt(19) === 46 && value.charCodeAt(23) === 90) {
    const year = digits(value, 0, 4);
    const month = digits(value, 5, 2);
    const day = digits(value, 8, 2);
    const hours = digits(value, 11, 2);
    const minutes = digits(value, 14, 2);
    const seconds = digits(value, 17, 2);
    const ms = digits(value, 20, 3);
    if (year >= 1e3 && month >= 1 && month <= 12 && day >= 1 && hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59 && seconds >= 0 && seconds <= 59 && ms >= 0) {
      const date = new Date(Date.UTC(year, month - 1, day, hours, minutes, seconds, ms));
      if (date.getUTCDate() === day) {
        return date;
      }
    }
  }
  return new Date(value);
}
var pad2, pad3, digits;
var init_date = __esm({
  "../node_modules/superjson/dist/date.js"() {
    init_shim();
    pad2 = (n) => n < 10 ? "0" + n : "" + n;
    pad3 = (n) => n < 10 ? "00" + n : n < 100 ? "0" + n : "" + n;
    digits = (s, from, count) => {
      let n = 0;
      for (let i = from; i < from + count; i++) {
        const d = s.charCodeAt(i) - 48;
        if (d < 0 || d > 9) {
          return -1;
        }
        n = n * 10 + d;
      }
      return n;
    };
  }
});

// ../node_modules/superjson/dist/transformer.js
function simpleTransformation(isApplicable, annotation, transform, untransform) {
  return {
    isApplicable,
    annotation,
    transform,
    untransform
  };
}
function compositeTransformation(isApplicable, annotation, transform, untransform) {
  return {
    isApplicable,
    annotation,
    transform,
    untransform
  };
}
function isInstanceOfRegisteredClass(potentialClass, superJson) {
  if (superJson.classRegistry.size > 0 && potentialClass?.constructor) {
    const isRegistered = !!superJson.classRegistry.getIdentifier(potentialClass.constructor);
    return isRegistered;
  }
  return false;
}
var simpleRules, symbolRule, constructorToName, bigIntConstructorToName, typedArrayRule, classRule, customRule, undefinedRule, bigintRule, dateRule, errorRule, regexpRule, setRule, mapRule, nonFiniteRule, negativeZeroRule, urlRule, objectRules, applySimple, transformRegisteredValue, transformValue, simpleRulesByAnnotation, untransformValue;
var init_transformer = __esm({
  "../node_modules/superjson/dist/transformer.js"() {
    init_shim();
    init_is();
    init_date();
    simpleRules = [
      simpleTransformation(isUndefined, "undefined", () => null, () => void 0),
      simpleTransformation(isBigint, "bigint", (v) => v.toString(), (v) => {
        if (typeof BigInt !== "undefined") {
          return BigInt(v);
        }
        console.error("Please add a BigInt polyfill.");
        return v;
      }),
      simpleTransformation(isDate, "Date", toISOString, parseISOString),
      simpleTransformation(isError, "Error", (v, superJson) => {
        const baseError = {
          name: v.name,
          message: v.message
        };
        if ("cause" in v) {
          baseError.cause = v.cause;
        }
        superJson.allowedErrorProps.forEach((prop) => {
          baseError[prop] = v[prop];
        });
        return baseError;
      }, (v, superJson) => {
        const e = "cause" in v ? new Error(v.message, { cause: v.cause }) : new Error(v.message);
        e.name = v.name;
        e.stack = v.stack;
        superJson.allowedErrorProps.forEach((prop) => {
          e[prop] = v[prop];
        });
        return e;
      }),
      simpleTransformation(isRegExp, "regexp", (v) => "" + v, (regex) => {
        const body = regex.slice(1, regex.lastIndexOf("/"));
        const flags = regex.slice(regex.lastIndexOf("/") + 1);
        return new RegExp(body, flags);
      }),
      simpleTransformation(
        isSet,
        "set",
        // (sets only exist in es6+)
        // eslint-disable-next-line es5/no-es6-methods
        (v) => [...v.values()],
        (v) => new Set(v)
      ),
      simpleTransformation(isMap, "map", (v) => [...v.entries()], (v) => new Map(v)),
      simpleTransformation((v) => isNaNValue(v) || isInfinite(v), "number", (v) => {
        if (isNaNValue(v)) {
          return "NaN";
        }
        if (v > 0) {
          return "Infinity";
        } else {
          return "-Infinity";
        }
      }, Number),
      simpleTransformation((v) => v === 0 && 1 / v === -Infinity, "number", () => {
        return "-0";
      }, Number),
      simpleTransformation(isURL, "URL", (v) => v.toString(), (v) => new URL(v))
    ];
    symbolRule = compositeTransformation((s, superJson) => {
      if (superJson.symbolRegistry.size > 0 && isSymbol(s)) {
        const isRegistered = !!superJson.symbolRegistry.getIdentifier(s);
        return isRegistered;
      }
      return false;
    }, (s, superJson) => {
      const identifier = superJson.symbolRegistry.getIdentifier(s);
      return ["symbol", identifier];
    }, (v) => v.description, (_, a, superJson) => {
      const value = superJson.symbolRegistry.getValue(a[1]);
      if (!value) {
        throw new Error("Trying to deserialize unknown symbol");
      }
      return value;
    });
    constructorToName = [
      Int8Array,
      Uint8Array,
      Int16Array,
      Uint16Array,
      Int32Array,
      Uint32Array,
      Float32Array,
      Float64Array,
      Uint8ClampedArray
    ].reduce((obj, ctor) => {
      obj[ctor.name] = ctor;
      return obj;
    }, {});
    bigIntConstructorToName = {};
    if (typeof BigInt64Array !== "undefined") {
      bigIntConstructorToName[BigInt64Array.name] = BigInt64Array;
    }
    if (typeof BigUint64Array !== "undefined") {
      bigIntConstructorToName[BigUint64Array.name] = BigUint64Array;
    }
    typedArrayRule = compositeTransformation(isTypedArray, (v) => ["typed-array", v.constructor.name], (v) => [...v].map((n) => {
      if (typeof n === "bigint") {
        return n.toString();
      }
      if (typeof n === "number") {
        if (Number.isNaN(n))
          return "NaN";
        if (n === Infinity)
          return "Infinity";
        if (n === -Infinity)
          return "-Infinity";
        if (n === 0 && 1 / n === -Infinity)
          return "-0";
      }
      return n;
    }), (v, a) => {
      const bigIntCtor = bigIntConstructorToName[a[1]];
      if (bigIntCtor) {
        const values2 = v.map((n) => BigInt(n));
        return new bigIntCtor(values2);
      }
      const ctor = constructorToName[a[1]];
      if (!ctor) {
        throw new Error("Trying to deserialize unknown typed array");
      }
      const values = v.map((n) => {
        if (n === "NaN")
          return NaN;
        if (n === "Infinity")
          return Infinity;
        if (n === "-Infinity")
          return -Infinity;
        if (n === "-0")
          return -0;
        return n;
      });
      return new ctor(values);
    });
    classRule = compositeTransformation(isInstanceOfRegisteredClass, (clazz, superJson) => {
      const identifier = superJson.classRegistry.getIdentifier(clazz.constructor);
      return ["class", identifier];
    }, (clazz, superJson) => {
      const allowedProps = superJson.classRegistry.getAllowedProps(clazz.constructor);
      if (!allowedProps) {
        return { ...clazz };
      }
      const result = {};
      allowedProps.forEach((prop) => {
        result[prop] = clazz[prop];
      });
      return result;
    }, (v, a, superJson) => {
      const clazz = superJson.classRegistry.getValue(a[1]);
      if (!clazz) {
        throw new Error(`Trying to deserialize unknown class '${a[1]}' - check https://github.com/blitz-js/superjson/issues/116#issuecomment-773996564`);
      }
      return Object.assign(Object.create(clazz.prototype), v);
    });
    customRule = compositeTransformation((value, superJson) => {
      return !!superJson.customTransformerRegistry.findApplicable(value);
    }, (value, superJson) => {
      const transformer = superJson.customTransformerRegistry.findApplicable(value);
      return ["custom", transformer.name];
    }, (value, superJson) => {
      const transformer = superJson.customTransformerRegistry.findApplicable(value);
      return transformer.serialize(value);
    }, (v, a, superJson) => {
      const transformer = superJson.customTransformerRegistry.findByName(a[1]);
      if (!transformer) {
        throw new Error("Trying to deserialize unknown custom value");
      }
      return transformer.deserialize(v);
    });
    [undefinedRule, bigintRule, dateRule, errorRule, regexpRule, setRule, mapRule, nonFiniteRule, negativeZeroRule, urlRule] = simpleRules;
    objectRules = [dateRule, errorRule, regexpRule, setRule, mapRule, urlRule];
    applySimple = (rule, value, superJson) => ({
      value: rule.transform(value, superJson),
      type: rule.annotation
    });
    transformRegisteredValue = (value, superJson) => {
      if (classRule.isApplicable(value, superJson)) {
        return {
          value: classRule.transform(value, superJson),
          type: classRule.annotation(value, superJson)
        };
      }
      if (symbolRule.isApplicable(value, superJson)) {
        return {
          value: symbolRule.transform(value, superJson),
          type: symbolRule.annotation(value, superJson)
        };
      }
      if (superJson.customTransformerRegistry.size > 0) {
        const transformer = superJson.customTransformerRegistry.findApplicable(value);
        if (transformer) {
          return {
            value: transformer.serialize(value),
            type: ["custom", transformer.name]
          };
        }
      }
      return void 0;
    };
    transformValue = (value, superJson) => {
      const registered = transformRegisteredValue(value, superJson);
      if (registered) {
        return registered;
      }
      switch (typeof value) {
        case "undefined":
          return applySimple(undefinedRule, value, superJson);
        case "bigint":
          return applySimple(bigintRule, value, superJson);
        case "number":
          if (nonFiniteRule.isApplicable(value, superJson)) {
            return applySimple(nonFiniteRule, value, superJson);
          }
          if (negativeZeroRule.isApplicable(value, superJson)) {
            return applySimple(negativeZeroRule, value, superJson);
          }
          return void 0;
        case "object":
        case "function": {
          if (value === null) {
            return void 0;
          }
          if (typedArrayRule.isApplicable(value, superJson)) {
            return {
              value: typedArrayRule.transform(value, superJson),
              type: typedArrayRule.annotation(value, superJson)
            };
          }
          for (let i = 0; i < objectRules.length; i++) {
            if (objectRules[i].isApplicable(value, superJson)) {
              return applySimple(objectRules[i], value, superJson);
            }
          }
          return void 0;
        }
        default:
          return void 0;
      }
    };
    simpleRulesByAnnotation = {};
    simpleRules.forEach((rule) => {
      simpleRulesByAnnotation[rule.annotation] = rule;
    });
    untransformValue = (json, type, superJson) => {
      if (isArray(type)) {
        switch (type[0]) {
          case "symbol":
            return symbolRule.untransform(json, type, superJson);
          case "class":
            return classRule.untransform(json, type, superJson);
          case "custom":
            return customRule.untransform(json, type, superJson);
          case "typed-array":
            return typedArrayRule.untransform(json, type, superJson);
          default:
            throw new Error("Unknown transformation: " + type);
        }
      } else {
        const transformation = simpleRulesByAnnotation[type];
        if (!transformation) {
          throw new Error("Unknown transformation: " + type);
        }
        return transformation.untransform(json, superJson);
      }
    };
  }
});

// ../node_modules/superjson/dist/util.js
function forEach(record, run) {
  const keys = Object.keys(record);
  for (let i = 0; i < keys.length; i++) {
    run(record[keys[i]], keys[i]);
  }
}
function includes(arr, value) {
  return arr.indexOf(value) !== -1;
}
function copy(target) {
  if (typeof target !== "object" || target === null) {
    return target;
  }
  if (Symbol.toStringTag in target) {
    const type = getType(target);
    if (type === "Array") {
      return target.map(copy);
    }
    return type === "Object" ? copyObject(target) : target;
  }
  if (isArray(target)) {
    return target.map(copy);
  }
  return copyObject(target);
}
function copyObject(target) {
  const prototype = Object.getPrototypeOf(target);
  if (prototype !== Object.prototype || prototype.constructor !== Object) {
    return target;
  }
  const result = {};
  const keys = Object.keys(target);
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    if (key !== "__proto__") {
      result[key] = copy(target[key]);
    }
  }
  const symbols = Object.getOwnPropertySymbols(target);
  for (let i = 0; i < symbols.length; i++) {
    if (Object.prototype.propertyIsEnumerable.call(target, symbols[i])) {
      result[symbols[i]] = copy(target[symbols[i]]);
    }
  }
  return result;
}
var getType;
var init_util = __esm({
  "../node_modules/superjson/dist/util.js"() {
    init_shim();
    init_is();
    getType = (payload) => Object.prototype.toString.call(payload).slice(8, -1);
  }
});

// ../node_modules/superjson/dist/accessDeep.js
function validatePath(path) {
  let suspicious = false;
  for (let i = 0; i < path.length; i++) {
    const key = path[i];
    if (key === "__proto__" || key === "prototype" || key === "constructor") {
      suspicious = true;
      break;
    }
  }
  if (!suspicious) {
    return;
  }
  if (includes(path, "__proto__")) {
    throw new Error("__proto__ is not allowed as a property");
  }
  if (includes(path, "prototype")) {
    throw new Error("prototype is not allowed as a property");
  }
  if (includes(path, "constructor")) {
    throw new Error("constructor is not allowed as a property");
  }
}
var getNthKey, getDeep, walk, walkDeep, setDeep;
var init_accessDeep = __esm({
  "../node_modules/superjson/dist/accessDeep.js"() {
    init_shim();
    init_is();
    init_util();
    getNthKey = (value, n) => {
      if (n > value.size)
        throw new Error("index out of bounds");
      const keys = value.keys();
      while (n > 0) {
        keys.next();
        n--;
      }
      return keys.next().value;
    };
    getDeep = (object, path) => {
      validatePath(path);
      for (let i = 0; i < path.length; i++) {
        const key = path[i];
        if (isSet(object)) {
          object = getNthKey(object, +key);
        } else if (isMap(object)) {
          const row = +key;
          const type = +path[++i] === 0 ? "key" : "value";
          const keyOfRow = getNthKey(object, row);
          switch (type) {
            case "key":
              object = keyOfRow;
              break;
            case "value":
              object = object.get(keyOfRow);
              break;
          }
        } else {
          object = object[key];
        }
      }
      return object;
    };
    walk = (parent, path) => {
      let i = 0;
      for (; i < path.length - 1; i++) {
        const key = path[i];
        if (isArray(parent)) {
          const index = +key;
          parent = parent[index];
        } else if (isPlainObject(parent)) {
          parent = parent[key];
        } else if (isSet(parent)) {
          const row = +key;
          parent = getNthKey(parent, row);
        } else if (isMap(parent)) {
          const isEnd = i === path.length - 2;
          if (isEnd) {
            break;
          }
          const row = +key;
          const type = +path[++i] === 0 ? "key" : "value";
          const keyOfRow = getNthKey(parent, row);
          switch (type) {
            case "key":
              parent = keyOfRow;
              break;
            case "value":
              parent = parent.get(keyOfRow);
              break;
          }
        }
      }
      return [parent, i];
    };
    walkDeep = (object, path) => {
      validatePath(path);
      const [parent, rest] = walk(object, path);
      return [parent, path.slice(rest)];
    };
    setDeep = (object, path, mapper) => {
      validatePath(path);
      if (path.length === 0) {
        return mapper(object);
      }
      const [parent] = walk(object, path);
      const lastKey = path[path.length - 1];
      if (isArray(parent)) {
        parent[+lastKey] = mapper(parent[+lastKey]);
      } else if (isPlainObject(parent)) {
        parent[lastKey] = mapper(parent[lastKey]);
      }
      if (isSet(parent)) {
        const index = +lastKey;
        const oldValue = getNthKey(parent, index);
        const newValue = mapper(oldValue);
        if (oldValue !== newValue) {
          const values = [...parent];
          values[index] = newValue;
          parent.clear();
          values.forEach((value) => parent.add(value));
        }
      }
      if (isMap(parent)) {
        const row = +path[path.length - 2];
        const keyToRow = getNthKey(parent, row);
        const type = +lastKey === 0 ? "key" : "value";
        switch (type) {
          case "key": {
            const newKey = mapper(keyToRow);
            if (newKey !== keyToRow) {
              const entries = [...parent];
              parent.clear();
              entries.forEach(([k, v]) => parent.set(k === keyToRow ? newKey : k, v));
            }
            break;
          }
          case "value": {
            parent.set(keyToRow, mapper(parent.get(keyToRow)));
            break;
          }
        }
      }
      return object;
    };
  }
});

// ../node_modules/superjson/dist/plainer.js
function applyValueAnnotations(plain, annotations, version, superJson) {
  const legacyPaths = enableLegacyPaths(version);
  const apply = (node, path, tree, error) => {
    if (!tree) {
      return node;
    }
    const children = isArray(tree) ? tree[1] : tree;
    if (children) {
      let parent;
      let rest = [];
      if (!error) {
        try {
          [parent, rest] = walkDeep(node, path);
        } catch (e) {
          error = e;
        }
      }
      for (const key of Object.keys(children)) {
        apply(parent, [...rest, ...parsePath(key, legacyPaths)], children[key], error);
      }
    }
    if (!isArray(tree)) {
      return node;
    }
    if (error) {
      throw error;
    }
    return setDeep(node, path, (v) => untransformValue(v, tree[0], superJson));
  };
  return apply(plain, [], annotations);
}
function applyReferentialEqualityAnnotations(plain, annotations, version) {
  const legacyPaths = enableLegacyPaths(version);
  function apply(identicalPaths, path) {
    const object = getDeep(plain, parsePath(path, legacyPaths));
    identicalPaths.map((path2) => parsePath(path2, legacyPaths)).forEach((identicalObjectPath) => {
      plain = setDeep(plain, identicalObjectPath, () => object);
    });
  }
  if (isArray(annotations)) {
    const [root, other] = annotations;
    root.forEach((identicalPath) => {
      plain = setDeep(plain, parsePath(identicalPath, legacyPaths), () => plain);
    });
    if (other) {
      forEach(other, apply);
    }
  } else {
    forEach(annotations, apply);
  }
  return plain;
}
function generateReferentialEqualityAnnotations(identitites, dedupe) {
  const result = {};
  let rootEqualityPaths = void 0;
  identitites.forEach((paths) => {
    if (paths.length <= 1) {
      return;
    }
    if (!dedupe) {
      paths = paths.map((path) => path.map(String)).sort((a, b) => a.length - b.length);
    }
    const [representativePath, ...identicalPaths] = paths;
    if (representativePath.length === 0) {
      rootEqualityPaths = identicalPaths.map(stringifyPath);
    } else {
      result[stringifyPath(representativePath)] = identicalPaths.map(stringifyPath);
    }
  });
  if (rootEqualityPaths) {
    if (isEmptyObject(result)) {
      return [rootEqualityPaths];
    } else {
      return [rootEqualityPaths, result];
    }
  } else {
    return isEmptyObject(result) ? void 0 : result;
  }
}
function materialize(pending, prefix, out) {
  const { indices, rest } = pending;
  for (let i = 0; i < indices.length; i += 2) {
    out[prefix + indices[i]] = indices[i + 1];
  }
  for (let i = 0; i < rest.length; i += 2) {
    const value = rest[i + 1];
    if (value instanceof PendingAnnotations) {
      materialize(value, prefix + rest[i], out);
    } else {
      out[prefix + rest[i]] = value;
    }
  }
  return out;
}
function walk2(object, ctx, parent, key) {
  const primitive = isPrimitive(object);
  let seen;
  if (!primitive) {
    seen = ctx.seen.get(object);
    if (seen) {
      (seen.more ?? (seen.more = [])).push(new PathNode(parent, key));
      if (seen.done) {
        if (ctx.dedupe) {
          ctx.annotations = void 0;
          return null;
        }
        ctx.annotations = seen.annotations;
        return seen.value;
      }
      ctx.annotations = void 0;
      return isDeep(object, ctx.superJson) ? null : leaf(object, ctx, seen);
    }
    seen = new Seen(parent, key);
    ctx.seen.set(object, seen);
    parent = seen;
  }
  const plainContainer = !primitive && isPlainContainer(object);
  if (!plainContainer && !isDeep(object, ctx.superJson)) {
    return leaf(object, ctx, seen);
  }
  if (primitive && key !== null) {
    parent = new PathNode(parent, key);
  }
  const transformationResult = plainContainer ? transformRegisteredValue(object, ctx.superJson) : transformValue(object, ctx.superJson);
  const transformed = transformationResult?.value ?? object;
  const transformedValue = isArray(transformed) ? [] : {};
  let inner;
  const keys = Object.keys(transformed);
  for (let i = 0; i < keys.length; i++) {
    const index = keys[i];
    if (index === "__proto__" || index === "constructor" || index === "prototype") {
      throw new Error(`Detected property ${index}. This is a prototype pollution risk, please remove it from your object.`);
    }
    transformedValue[index] = walk2(transformed[index], ctx, parent, index);
    const childAnnotations = ctx.annotations;
    if (childAnnotations !== void 0) {
      inner ?? (inner = new PendingAnnotations());
      const escaped = escapeKey(index);
      if (childAnnotations instanceof PendingAnnotations) {
        inner.rest.push(escaped + ".", childAnnotations);
      } else if (isArrayIndex(escaped)) {
        inner.indices.push(escaped, childAnnotations);
      } else {
        inner.rest.push(escaped, childAnnotations);
      }
    }
  }
  const annotations = inner ? transformationResult ? [transformationResult.type, materialize(inner, "", {})] : inner : transformationResult ? [transformationResult.type] : void 0;
  return finish(ctx, seen, transformedValue, annotations);
}
function leaf(object, ctx, seen) {
  const transformed = transformValue(object, ctx.superJson);
  return transformed ? finish(ctx, seen, transformed.value, [transformed.type]) : finish(ctx, seen, object, void 0);
}
function finish(ctx, seen, value, annotations) {
  if (seen) {
    seen.done = true;
    seen.value = value;
    seen.annotations = annotations;
  }
  ctx.annotations = annotations;
  return value;
}
function walkRoot(object, superJson, dedupe) {
  const ctx = {
    superJson,
    dedupe,
    seen: /* @__PURE__ */ new Map(),
    annotations: void 0
  };
  const transformedValue = walk2(object, ctx, null, null);
  const identities = /* @__PURE__ */ new Map();
  ctx.seen.forEach((seen, value) => {
    if (seen.more) {
      identities.set(value, pathsOf(seen));
    }
  });
  return {
    transformedValue,
    annotations: toRecord(ctx.annotations),
    identities
  };
}
var enableLegacyPaths, isDeep, PathNode, Seen, toPath, pathsOf, PendingAnnotations, isArrayIndex, toRecord, isPlainContainer;
var init_plainer = __esm({
  "../node_modules/superjson/dist/plainer.js"() {
    init_shim();
    init_is();
    init_pathstringifier();
    init_transformer();
    init_util();
    init_pathstringifier();
    init_accessDeep();
    enableLegacyPaths = (version) => version < 1;
    isDeep = (object, superJson) => isPlainObject(object) || isArray(object) || isMap(object) || isSet(object) || isError(object) || isInstanceOfRegisteredClass(object, superJson);
    PathNode = class {
      /** `key` is null only for the root. */
      constructor(parent, key) {
        this.parent = parent;
        this.key = key;
      }
    };
    Seen = class extends PathNode {
      constructor() {
        super(...arguments);
        this.more = void 0;
        this.done = false;
        this.value = void 0;
        this.annotations = void 0;
      }
    };
    toPath = (node) => {
      const path = [];
      for (; node; node = node.parent) {
        if (node.key !== null) {
          path.push(node.key);
        }
      }
      return path.reverse();
    };
    pathsOf = (seen) => {
      const paths = [toPath(seen)];
      seen.more?.forEach((node) => paths.push(toPath(node)));
      return paths;
    };
    PendingAnnotations = class {
      constructor() {
        this.indices = [];
        this.rest = [];
      }
    };
    isArrayIndex = (key) => {
      const length = key.length;
      if (length === 0 || length > 10) {
        return false;
      }
      for (let i = 0; i < length; i++) {
        const code = key.charCodeAt(i);
        if (code < 48 || code > 57) {
          return false;
        }
      }
      if (key.charCodeAt(0) === 48) {
        return length === 1;
      }
      return length < 10 || +key < 4294967295;
    };
    toRecord = (annotations) => annotations instanceof PendingAnnotations ? materialize(annotations, "", {}) : annotations;
    isPlainContainer = (object) => isPlainObject(object) || isArray(object) && Object.getPrototypeOf(object) === Array.prototype;
  }
});

// ../node_modules/superjson/dist/index.js
var SuperJSON, serialize, deserialize, stringify, parse, registerClass, registerCustom, registerSymbol, allowErrorProps;
var init_dist4 = __esm({
  "../node_modules/superjson/dist/index.js"() {
    init_shim();
    init_class_registry();
    init_registry();
    init_custom_transformer_registry();
    init_plainer();
    init_util();
    SuperJSON = class {
      /**
       * @param dedupeReferentialEqualities  If true, SuperJSON will make sure only one instance of referentially equal objects are serialized and the rest are replaced with `null`.
       */
      constructor({ dedupe = false } = {}) {
        this.classRegistry = new ClassRegistry();
        this.symbolRegistry = new Registry((s) => s.description ?? "");
        this.customTransformerRegistry = new CustomTransformerRegistry();
        this.allowedErrorProps = [];
        this.dedupe = dedupe;
      }
      serialize(object) {
        const output = walkRoot(object, this, this.dedupe);
        const res = {
          json: output.transformedValue
        };
        if (output.annotations) {
          res.meta = {
            ...res.meta,
            values: output.annotations
          };
        }
        const equalityAnnotations = generateReferentialEqualityAnnotations(output.identities, this.dedupe);
        if (equalityAnnotations) {
          res.meta = {
            ...res.meta,
            referentialEqualities: equalityAnnotations
          };
        }
        if (res.meta)
          res.meta.v = 1;
        return res;
      }
      deserialize(payload, options) {
        const { json, meta } = payload;
        let result = options?.inPlace ? json : copy(json);
        if (meta?.values) {
          result = applyValueAnnotations(result, meta.values, meta.v ?? 0, this);
        }
        if (meta?.referentialEqualities) {
          result = applyReferentialEqualityAnnotations(result, meta.referentialEqualities, meta.v ?? 0);
        }
        return result;
      }
      stringify(object) {
        return JSON.stringify(this.serialize(object));
      }
      parse(string) {
        return this.deserialize(JSON.parse(string), { inPlace: true });
      }
      registerClass(v, options) {
        this.classRegistry.register(v, options);
      }
      registerSymbol(v, identifier) {
        this.symbolRegistry.register(v, identifier);
      }
      registerCustom(transformer, name) {
        this.customTransformerRegistry.register({
          name,
          ...transformer
        });
      }
      allowErrorProps(...props) {
        this.allowedErrorProps.push(...props);
      }
    };
    SuperJSON.defaultInstance = new SuperJSON();
    SuperJSON.serialize = SuperJSON.defaultInstance.serialize.bind(SuperJSON.defaultInstance);
    SuperJSON.deserialize = SuperJSON.defaultInstance.deserialize.bind(SuperJSON.defaultInstance);
    SuperJSON.stringify = SuperJSON.defaultInstance.stringify.bind(SuperJSON.defaultInstance);
    SuperJSON.parse = SuperJSON.defaultInstance.parse.bind(SuperJSON.defaultInstance);
    SuperJSON.registerClass = SuperJSON.defaultInstance.registerClass.bind(SuperJSON.defaultInstance);
    SuperJSON.registerSymbol = SuperJSON.defaultInstance.registerSymbol.bind(SuperJSON.defaultInstance);
    SuperJSON.registerCustom = SuperJSON.defaultInstance.registerCustom.bind(SuperJSON.defaultInstance);
    SuperJSON.allowErrorProps = SuperJSON.defaultInstance.allowErrorProps.bind(SuperJSON.defaultInstance);
    serialize = SuperJSON.serialize;
    deserialize = SuperJSON.deserialize;
    stringify = SuperJSON.stringify;
    parse = SuperJSON.parse;
    registerClass = SuperJSON.registerClass;
    registerCustom = SuperJSON.registerCustom;
    registerSymbol = SuperJSON.registerSymbol;
    allowErrorProps = SuperJSON.allowErrorProps;
  }
});

// ../node_modules/@noble/ciphers/utils.js
function isBytes3(a) {
  return a instanceof Uint8Array || ArrayBuffer.isView(a) && a.constructor.name === "Uint8Array" && "BYTES_PER_ELEMENT" in a && a.BYTES_PER_ELEMENT === 1;
}
function anumber3(n, title = "") {
  if (typeof n !== "number")
    throw new TypeError(atitle2(title) + "expected number, got " + typeof n);
  if (!Number.isSafeInteger(n) || n < 0)
    throw new RangeError(atitle2(title) + "expected integer >= 0, got " + n);
  return n;
}
function abytes3(value, length, title = "") {
  if (isBytes3(value) && (length === void 0 || value.length === length))
    return value;
  if (length !== void 0)
    anumber3(length, "length");
  const bytes = isBytes3(value);
  const ofLen = length !== void 0 ? ` of length ${length}` : "";
  const got = bytes ? `length=${value.length}` : `type=${typeof value}`;
  const message = atitle2(title) + "expected Uint8Array" + ofLen + ", got " + got;
  if (!bytes)
    throw new TypeError(message);
  throw new RangeError(message);
}
function clean2(...arrays) {
  for (let i = 0; i < arrays.length; i++) {
    arrays[i].fill(0);
  }
}
function byteSwap(word) {
  return word << 24 & 4278190080 | word << 8 & 16711680 | word >>> 8 & 65280 | word >>> 24 & 255;
}
function equalBytes(a, b) {
  a = abytes3(a);
  b = abytes3(b);
  if (a.length !== b.length)
    return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++)
    diff |= a[i] ^ b[i];
  return diff === 0;
}
function _checkExtraAAD(args, withAAD, start = 0) {
  for (let i = start; i < args.length; i++) {
    if (isBytes3(args[i]))
      throw new TypeError(withAAD ? "AAD expected as a single argument" : "AAD not supported");
  }
}
function _consumeEncryption(consumed) {
  if (!consumed)
    return true;
  const error = new Error("cannot encrypt() twice with same key + nonce");
  Object.defineProperty(error, "code", { value: "ERR_CIPHER_ENCRYPT_TWICE" });
  throw error;
}
function copyBytes(bytes) {
  abytes3(bytes);
  const res = new Uint8Array(bytes.length);
  res.set(bytes);
  return res;
}
var atitle2, isLE, wrapCipher;
var init_utils2 = __esm({
  "../node_modules/@noble/ciphers/utils.js"() {
    init_shim();
    atitle2 = (title) => title ? `"${title}" ` : "";
    isLE = /* @__PURE__ */ (() => new Uint8Array(new Uint32Array([287454020]).buffer)[0] === 68)();
    wrapCipher = /* @__NO_SIDE_EFFECTS__ */ (params, constructor) => {
      function wrappedCipher(key, ...args) {
        abytes3(key, void 0, "key");
        if (params.nonceLength !== void 0) {
          const nonce = args[0];
          abytes3(nonce, params.varSizeNonce ? void 0 : params.nonceLength, "nonce");
          args[0] = copyBytes(nonce);
        }
        const tagl = params.tagLength;
        const aadStart = params.nonceLength !== void 0 ? 1 : 0;
        if (!params.withAAD)
          _checkExtraAAD(args, false, aadStart);
        if (params.withAAD && args[aadStart] !== void 0)
          abytes3(args[aadStart], void 0, "AAD");
        const cipher = constructor(key, ...args);
        const checkOutput = (fnLength, output) => {
          if (output !== void 0) {
            if (fnLength !== 2)
              throw new TypeError("cipher output not supported");
            abytes3(output, void 0, "output");
          }
        };
        let consumed = false;
        const wrCipher = {
          encrypt(data, output) {
            consumed = _consumeEncryption(consumed);
            abytes3(data, void 0, "data");
            checkOutput(cipher.encrypt.length, output);
            return cipher.encrypt(data, output);
          },
          decrypt(data, output) {
            abytes3(data, void 0, "data");
            if (tagl && data.length < tagl)
              throw new Error('"ciphertext" expected length >= tagLength=' + tagl);
            checkOutput(cipher.decrypt.length, output);
            return cipher.decrypt(data, output);
          }
        };
        return wrCipher;
      }
      Object.assign(wrappedCipher, params);
      return wrappedCipher;
    };
  }
});

// ../node_modules/@noble/ciphers/_polyval.js
function fillTables(w0, w1, w2, w3, tables, bits, h0, h1, h2, h3) {
  const n = 1 << bits;
  for (let t = 0; t < tables; t++) {
    const off = t * n;
    w0[off] = 0;
    w1[off] = 0;
    w2[off] = 0;
    w3[off] = 0;
    for (let bit = n >>> 1; bit >= 1; bit >>>= 1) {
      const idx = off + bit;
      w0[idx] = h0;
      w1[idx] = h1;
      w2[idx] = h2;
      w3[idx] = h3;
      const m = -(h3 & 1);
      h3 = h3 >>> 1 | h2 << 31;
      h2 = h2 >>> 1 | h1 << 31;
      h1 = h1 >>> 1 | h0 << 31;
      h0 = h0 >>> 1 ^ 3774873600 & m;
    }
    for (let i = 2; i < n; i <<= 1) {
      const bi = off + i;
      const b0 = w0[bi];
      const b1 = w1[bi];
      const b2 = w2[bi];
      const b3 = w3[bi];
      for (let j = 1; j < i; j++) {
        const ji = off + j;
        const di = bi + j;
        w0[di] = b0 ^ w0[ji];
        w1[di] = b1 ^ w1[ji];
        w2[di] = b2 ^ w2[ji];
        w3[di] = b3 ^ w3[ji];
      }
    }
  }
}
function mulBlock(w0, w1, w2, w3, big, s0, s1, s2, s3) {
  let z0 = 0;
  let z1 = 0;
  let z2 = 0;
  let z3 = 0;
  for (let wi = 3; wi >= 0; wi--) {
    let w = wi === 3 ? s3 : wi === 2 ? s2 : wi === 1 ? s1 : s0;
    if (big) {
      if (wi < 3) {
        const a = z3;
        z3 = z2;
        z2 = z1;
        z1 = z0 ^ a << 31 ^ a << 30 ^ a << 25;
        z0 = a ^ a >>> 1 ^ a >>> 2 ^ a >>> 7;
      }
      const i0 = w >>> 24;
      const i1 = (w >>> 16 & 255) + 256;
      const i2 = (w >>> 8 & 255) + 512;
      const i3 = (w & 255) + 768;
      z0 ^= w0[i0] ^ w0[i1] ^ w0[i2] ^ w0[i3];
      z1 ^= w1[i0] ^ w1[i1] ^ w1[i2] ^ w1[i3];
      z2 ^= w2[i0] ^ w2[i1] ^ w2[i2] ^ w2[i3];
      z3 ^= w3[i0] ^ w3[i1] ^ w3[i2] ^ w3[i3];
    } else {
      for (let k = 0; k < 4; k++) {
        const r = R8[z3 & 255];
        z3 = z3 >>> 8 | z2 << 24;
        z2 = z2 >>> 8 | z1 << 24;
        z1 = z1 >>> 8 | z0 << 24;
        z0 = z0 >>> 8 ^ r;
        const hi = w >>> 4 & 15;
        const lo = (w & 15) + 16;
        z0 ^= w0[hi] ^ w0[lo];
        z1 ^= w1[hi] ^ w1[lo];
        z2 ^= w2[hi] ^ w2[lo];
        z3 ^= w3[hi] ^ w3[lo];
        w >>>= 8;
      }
    }
  }
  ST[0] = z0;
  ST[1] = z1;
  ST[2] = z2;
  ST[3] = z3;
}
function qm8ScratchBlocks(data, fullBytes, rev) {
  let s0 = ST[0], s1 = ST[1], s2 = ST[2], s3 = ST[3];
  if (!rev) {
    for (let p = 0; p < fullBytes; p += 16) {
      let i0 = s3 >>> 24 ^ data[p + 12], i1 = ((s3 >>> 16 ^ data[p + 13]) & 255) + 256;
      let i2 = ((s3 >>> 8 ^ data[p + 14]) & 255) + 512, i3 = ((s3 ^ data[p + 15]) & 255) + 768;
      let z0 = W0[i0] ^ W0[i1] ^ W0[i2] ^ W0[i3], z1 = W1[i0] ^ W1[i1] ^ W1[i2] ^ W1[i3];
      let z2 = W2[i0] ^ W2[i1] ^ W2[i2] ^ W2[i3], z3 = W3[i0] ^ W3[i1] ^ W3[i2] ^ W3[i3];
      let a = z3;
      z3 = z2;
      z2 = z1;
      z1 = z0 ^ a << 31 ^ a << 30 ^ a << 25;
      z0 = a ^ a >>> 1 ^ a >>> 2 ^ a >>> 7;
      i0 = s2 >>> 24 ^ data[p + 8];
      i1 = ((s2 >>> 16 ^ data[p + 9]) & 255) + 256;
      i2 = ((s2 >>> 8 ^ data[p + 10]) & 255) + 512;
      i3 = ((s2 ^ data[p + 11]) & 255) + 768;
      z0 ^= W0[i0] ^ W0[i1] ^ W0[i2] ^ W0[i3];
      z1 ^= W1[i0] ^ W1[i1] ^ W1[i2] ^ W1[i3];
      z2 ^= W2[i0] ^ W2[i1] ^ W2[i2] ^ W2[i3];
      z3 ^= W3[i0] ^ W3[i1] ^ W3[i2] ^ W3[i3];
      a = z3;
      z3 = z2;
      z2 = z1;
      z1 = z0 ^ a << 31 ^ a << 30 ^ a << 25;
      z0 = a ^ a >>> 1 ^ a >>> 2 ^ a >>> 7;
      i0 = s1 >>> 24 ^ data[p + 4];
      i1 = ((s1 >>> 16 ^ data[p + 5]) & 255) + 256;
      i2 = ((s1 >>> 8 ^ data[p + 6]) & 255) + 512;
      i3 = ((s1 ^ data[p + 7]) & 255) + 768;
      z0 ^= W0[i0] ^ W0[i1] ^ W0[i2] ^ W0[i3];
      z1 ^= W1[i0] ^ W1[i1] ^ W1[i2] ^ W1[i3];
      z2 ^= W2[i0] ^ W2[i1] ^ W2[i2] ^ W2[i3];
      z3 ^= W3[i0] ^ W3[i1] ^ W3[i2] ^ W3[i3];
      a = z3;
      z3 = z2;
      z2 = z1;
      z1 = z0 ^ a << 31 ^ a << 30 ^ a << 25;
      z0 = a ^ a >>> 1 ^ a >>> 2 ^ a >>> 7;
      i0 = s0 >>> 24 ^ data[p];
      i1 = ((s0 >>> 16 ^ data[p + 1]) & 255) + 256;
      i2 = ((s0 >>> 8 ^ data[p + 2]) & 255) + 512;
      i3 = ((s0 ^ data[p + 3]) & 255) + 768;
      s0 = z0 ^ W0[i0] ^ W0[i1] ^ W0[i2] ^ W0[i3];
      s1 = z1 ^ W1[i0] ^ W1[i1] ^ W1[i2] ^ W1[i3];
      s2 = z2 ^ W2[i0] ^ W2[i1] ^ W2[i2] ^ W2[i3];
      s3 = z3 ^ W3[i0] ^ W3[i1] ^ W3[i2] ^ W3[i3];
    }
  } else {
    for (let p = 0; p < fullBytes; p += 16) {
      let i0 = s3 >>> 24 ^ data[p + 3], i1 = ((s3 >>> 16 ^ data[p + 2]) & 255) + 256;
      let i2 = ((s3 >>> 8 ^ data[p + 1]) & 255) + 512, i3 = ((s3 ^ data[p]) & 255) + 768;
      let z0 = W0[i0] ^ W0[i1] ^ W0[i2] ^ W0[i3], z1 = W1[i0] ^ W1[i1] ^ W1[i2] ^ W1[i3];
      let z2 = W2[i0] ^ W2[i1] ^ W2[i2] ^ W2[i3], z3 = W3[i0] ^ W3[i1] ^ W3[i2] ^ W3[i3];
      let a = z3;
      z3 = z2;
      z2 = z1;
      z1 = z0 ^ a << 31 ^ a << 30 ^ a << 25;
      z0 = a ^ a >>> 1 ^ a >>> 2 ^ a >>> 7;
      i0 = s2 >>> 24 ^ data[p + 7];
      i1 = ((s2 >>> 16 ^ data[p + 6]) & 255) + 256;
      i2 = ((s2 >>> 8 ^ data[p + 5]) & 255) + 512;
      i3 = ((s2 ^ data[p + 4]) & 255) + 768;
      z0 ^= W0[i0] ^ W0[i1] ^ W0[i2] ^ W0[i3];
      z1 ^= W1[i0] ^ W1[i1] ^ W1[i2] ^ W1[i3];
      z2 ^= W2[i0] ^ W2[i1] ^ W2[i2] ^ W2[i3];
      z3 ^= W3[i0] ^ W3[i1] ^ W3[i2] ^ W3[i3];
      a = z3;
      z3 = z2;
      z2 = z1;
      z1 = z0 ^ a << 31 ^ a << 30 ^ a << 25;
      z0 = a ^ a >>> 1 ^ a >>> 2 ^ a >>> 7;
      i0 = s1 >>> 24 ^ data[p + 11];
      i1 = ((s1 >>> 16 ^ data[p + 10]) & 255) + 256;
      i2 = ((s1 >>> 8 ^ data[p + 9]) & 255) + 512;
      i3 = ((s1 ^ data[p + 8]) & 255) + 768;
      z0 ^= W0[i0] ^ W0[i1] ^ W0[i2] ^ W0[i3];
      z1 ^= W1[i0] ^ W1[i1] ^ W1[i2] ^ W1[i3];
      z2 ^= W2[i0] ^ W2[i1] ^ W2[i2] ^ W2[i3];
      z3 ^= W3[i0] ^ W3[i1] ^ W3[i2] ^ W3[i3];
      a = z3;
      z3 = z2;
      z2 = z1;
      z1 = z0 ^ a << 31 ^ a << 30 ^ a << 25;
      z0 = a ^ a >>> 1 ^ a >>> 2 ^ a >>> 7;
      i0 = s0 >>> 24 ^ data[p + 15];
      i1 = ((s0 >>> 16 ^ data[p + 14]) & 255) + 256;
      i2 = ((s0 >>> 8 ^ data[p + 13]) & 255) + 512;
      i3 = ((s0 ^ data[p + 12]) & 255) + 768;
      s0 = z0 ^ W0[i0] ^ W0[i1] ^ W0[i2] ^ W0[i3];
      s1 = z1 ^ W1[i0] ^ W1[i1] ^ W1[i2] ^ W1[i3];
      s2 = z2 ^ W2[i0] ^ W2[i1] ^ W2[i2] ^ W2[i3];
      s3 = z3 ^ W3[i0] ^ W3[i1] ^ W3[i2] ^ W3[i3];
    }
  }
  ST[0] = s0;
  ST[1] = s1;
  ST[2] = s2;
  ST[3] = s3;
}
function _ghashScratchInit(h0, h1, h2, h3, totalLen) {
  ST[0] = 0;
  ST[1] = 0;
  ST[2] = 0;
  ST[3] = 0;
  const big = totalLen > BIG_THRESHOLD;
  fillTables(W0, W1, W2, W3, big ? 4 : 2, big ? 8 : 4, h0, h1, h2, h3);
  return big ? 1024 : 32;
}
function _ghashScratchReset() {
  ST[0] = 0;
  ST[1] = 0;
  ST[2] = 0;
  ST[3] = 0;
}
function _ghashScratchUpdate(wipeLen, data, rev) {
  const len = data.length;
  const full = len - len % BLOCK_SIZE;
  if (full > 0) {
    if (wipeLen === 1024) {
      qm8ScratchBlocks(data, full, rev);
    } else {
      for (let p = 0; p < full; p += BLOCK_SIZE) {
        if (!rev) {
          mulBlock(W0, W1, W2, W3, false, ST[0] ^ be32(data, p), ST[1] ^ be32(data, p + 4), ST[2] ^ be32(data, p + 8), ST[3] ^ be32(data, p + 12));
        } else {
          mulBlock(W0, W1, W2, W3, false, ST[0] ^ rbe32(data, p + 12), ST[1] ^ rbe32(data, p + 8), ST[2] ^ rbe32(data, p + 4), ST[3] ^ rbe32(data, p));
        }
      }
    }
  }
  if (full < len) {
    PAD.fill(0);
    PAD.set(data.subarray(full));
    try {
      if (wipeLen === 1024)
        qm8ScratchBlocks(PAD, BLOCK_SIZE, rev);
      else if (!rev)
        mulBlock(W0, W1, W2, W3, false, ST[0] ^ be32(PAD, 0), ST[1] ^ be32(PAD, 4), ST[2] ^ be32(PAD, 8), ST[3] ^ be32(PAD, 12));
      else
        mulBlock(W0, W1, W2, W3, false, ST[0] ^ rbe32(PAD, 12), ST[1] ^ rbe32(PAD, 8), ST[2] ^ rbe32(PAD, 4), ST[3] ^ rbe32(PAD, 0));
    } finally {
      PAD.fill(0);
    }
  }
}
function _ghashScratchWord(wipeLen, w0, w1, w2, w3) {
  mulBlock(W0, W1, W2, W3, wipeLen === 1024, ST[0] ^ w0, ST[1] ^ w1, ST[2] ^ w2, ST[3] ^ w3);
}
function _ghashScratchState() {
  return ST;
}
function _ghashScratchDigest(out, off, m0, m1, m2, m3, rev) {
  putBE32(out, off, ST[0] ^ m0);
  putBE32(out, off + 4, ST[1] ^ m1);
  putBE32(out, off + 8, ST[2] ^ m2);
  putBE32(out, off + 12, ST[3] ^ m3);
  if (rev)
    out.subarray(off, off + BLOCK_SIZE).reverse();
}
function _ghashScratchWipe(wipeLen) {
  ST.fill(0);
  PAD.fill(0);
  W0.fill(0, 0, wipeLen);
  W1.fill(0, 0, wipeLen);
  W2.fill(0, 0, wipeLen);
  W3.fill(0, 0, wipeLen);
}
var BLOCK_SIZE, BIG_THRESHOLD, R8, W0, W1, W2, W3, ST, PAD, be32, rbe32, putBE32;
var init_polyval = __esm({
  "../node_modules/@noble/ciphers/_polyval.js"() {
    init_shim();
    BLOCK_SIZE = 16;
    BIG_THRESHOLD = 512;
    R8 = /* @__PURE__ */ (() => {
      const t = new Int32Array(256);
      for (let i = 0; i < 256; i++) {
        let r = 0;
        for (let b = 0; b < 8; b++)
          if (i & 1 << b)
            r ^= 3774873600 >>> 7 - b;
        t[i] = r;
      }
      return t;
    })();
    W0 = /* @__PURE__ */ new Int32Array(1024);
    W1 = /* @__PURE__ */ new Int32Array(1024);
    W2 = /* @__PURE__ */ new Int32Array(1024);
    W3 = /* @__PURE__ */ new Int32Array(1024);
    ST = /* @__PURE__ */ new Int32Array(4);
    PAD = /* @__PURE__ */ new Uint8Array(BLOCK_SIZE);
    be32 = (b, i) => b[i] << 24 | b[i + 1] << 16 | b[i + 2] << 8 | b[i + 3];
    rbe32 = (b, i) => b[i + 3] << 24 | b[i + 2] << 16 | b[i + 1] << 8 | b[i];
    putBE32 = (o, off, v) => {
      o[off] = v >>> 24;
      o[off + 1] = v >>> 16;
      o[off + 2] = v >>> 8;
      o[off + 3] = v;
    };
  }
});

// ../node_modules/@noble/ciphers/aes.js
function validateKeyLength(key) {
  if (![16, 24, 32].includes(key.length))
    throw new Error('"aes key" expected Uint8Array of length 16/24/32, got length=' + key.length);
}
function mul2(n) {
  return n << 1 ^ POLY & -(n >> 7);
}
function mul(a, b) {
  let res = 0;
  for (; b > 0; b >>= 1) {
    res ^= a & -(b & 1);
    a = mul2(a);
  }
  return res;
}
function expandKeyInto(key, out) {
  abytes3(key, void 0, "aes key");
  validateKeyLength(key);
  const len = key.length;
  const nk = len >>> 2;
  const totalWords = len + 28;
  for (let i = 0, p = 0; i < nk; i++, p += 4)
    out[i] = le32(key, p);
  for (let i = nk; i < totalWords; i++) {
    let t = out[i - 1];
    if (i % nk === 0)
      t = subWord(rotr32_8(t)) ^ xPowers[i / nk - 1];
    else if (nk > 6 && (i & 7) === 4)
      t = subWord(t);
    out[i] = out[i - nk] ^ t;
  }
  return totalWords;
}
function aesEncBlockXK(s0, s1, s2, s3, totalWords) {
  const rkEnd = totalWords - 4;
  s0 ^= XK[0];
  s1 ^= XK[1];
  s2 ^= XK[2];
  s3 ^= XK[3];
  let t0 = 0, t1 = 0, t2 = 0, t3 = 0;
  for (let k = 4; k < rkEnd - 4; k += 8) {
    t0 = TE0[s0 & 255] ^ TE1[s1 >>> 8 & 255] ^ TE2[s2 >>> 16 & 255] ^ TE3[s3 >>> 24] ^ XK[k];
    t1 = TE0[s1 & 255] ^ TE1[s2 >>> 8 & 255] ^ TE2[s3 >>> 16 & 255] ^ TE3[s0 >>> 24] ^ XK[k + 1];
    t2 = TE0[s2 & 255] ^ TE1[s3 >>> 8 & 255] ^ TE2[s0 >>> 16 & 255] ^ TE3[s1 >>> 24] ^ XK[k + 2];
    t3 = TE0[s3 & 255] ^ TE1[s0 >>> 8 & 255] ^ TE2[s1 >>> 16 & 255] ^ TE3[s2 >>> 24] ^ XK[k + 3];
    s0 = TE0[t0 & 255] ^ TE1[t1 >>> 8 & 255] ^ TE2[t2 >>> 16 & 255] ^ TE3[t3 >>> 24] ^ XK[k + 4];
    s1 = TE0[t1 & 255] ^ TE1[t2 >>> 8 & 255] ^ TE2[t3 >>> 16 & 255] ^ TE3[t0 >>> 24] ^ XK[k + 5];
    s2 = TE0[t2 & 255] ^ TE1[t3 >>> 8 & 255] ^ TE2[t0 >>> 16 & 255] ^ TE3[t1 >>> 24] ^ XK[k + 6];
    s3 = TE0[t3 & 255] ^ TE1[t0 >>> 8 & 255] ^ TE2[t1 >>> 16 & 255] ^ TE3[t2 >>> 24] ^ XK[k + 7];
  }
  t0 = TE0[s0 & 255] ^ TE1[s1 >>> 8 & 255] ^ TE2[s2 >>> 16 & 255] ^ TE3[s3 >>> 24] ^ XK[rkEnd - 4];
  t1 = TE0[s1 & 255] ^ TE1[s2 >>> 8 & 255] ^ TE2[s3 >>> 16 & 255] ^ TE3[s0 >>> 24] ^ XK[rkEnd - 3];
  t2 = TE0[s2 & 255] ^ TE1[s3 >>> 8 & 255] ^ TE2[s0 >>> 16 & 255] ^ TE3[s1 >>> 24] ^ XK[rkEnd - 2];
  t3 = TE0[s3 & 255] ^ TE1[s0 >>> 8 & 255] ^ TE2[s1 >>> 16 & 255] ^ TE3[s2 >>> 24] ^ XK[rkEnd - 1];
  BLK[0] = (sbox[t0 & 255] | sbox[t1 >>> 8 & 255] << 8 | sbox[t2 >>> 16 & 255] << 16 | sbox[t3 >>> 24] << 24) ^ XK[rkEnd];
  BLK[1] = (sbox[t1 & 255] | sbox[t2 >>> 8 & 255] << 8 | sbox[t3 >>> 16 & 255] << 16 | sbox[t0 >>> 24] << 24) ^ XK[rkEnd + 1];
  BLK[2] = (sbox[t2 & 255] | sbox[t3 >>> 8 & 255] << 8 | sbox[t0 >>> 16 & 255] << 16 | sbox[t1 >>> 24] << 24) ^ XK[rkEnd + 2];
  BLK[3] = (sbox[t3 & 255] | sbox[t0 >>> 8 & 255] << 8 | sbox[t1 >>> 16 & 255] << 16 | sbox[t2 >>> 24] << 24) ^ XK[rkEnd + 3];
}
function ctrChunkR12Univ(r1_t0_base, u0_base, u1_base, u2_base, u3_base, lo, kb, isCtrLE, src32, dst32, p, end, o) {
  const m0 = XK[o], m1 = XK[o + 1], m2 = XK[o + 2], m3 = XK[o + 3];
  const m4 = XK[o + 4], m5 = XK[o + 5], m6 = XK[o + 6], m7 = XK[o + 7];
  const m8 = XK[o + 8], m9 = XK[o + 9], m10 = XK[o + 10], m11 = XK[o + 11];
  const m12 = XK[o + 12], m13 = XK[o + 13], m14 = XK[o + 14], m15 = XK[o + 15];
  const m16 = XK[o + 16], m17 = XK[o + 17], m18 = XK[o + 18], m19 = XK[o + 19];
  const m20 = XK[o + 20], m21 = XK[o + 21], m22 = XK[o + 22], m23 = XK[o + 23];
  const m24 = XK[o + 24], m25 = XK[o + 25], m26 = XK[o + 26], m27 = XK[o + 27];
  const m28 = XK[o + 28], m29 = XK[o + 29], m30 = XK[o + 30], m31 = XK[o + 31];
  const k12 = XK[12], k13 = XK[13], k14 = XK[14], k15 = XK[15];
  const k16 = XK[16], k17 = XK[17], k18 = XK[18], k19 = XK[19];
  const k20 = XK[20], k21 = XK[21], k22 = XK[22], k23 = XK[23];
  const k24 = XK[24], k25 = XK[25], k26 = XK[26], k27 = XK[27];
  for (; p < end; p += 4, lo++) {
    const rt0 = r1_t0_base ^ (isCtrLE ? TE0[lo ^ kb] : TE3[lo ^ kb]);
    let s0 = u0_base ^ TE0[rt0 & 255];
    let s1 = u1_base ^ TE3[rt0 >>> 24];
    let s2 = u2_base ^ TE2[rt0 >>> 16 & 255];
    let s3 = u3_base ^ TE1[rt0 >>> 8 & 255];
    let t0 = 0, t1 = 0, t2 = 0, t3 = 0;
    if (o > 12) {
      t0 = TE0[s0 & 255] ^ TE1[s1 >>> 8 & 255] ^ TE2[s2 >>> 16 & 255] ^ TE3[s3 >>> 24] ^ k12;
      t1 = TE0[s1 & 255] ^ TE1[s2 >>> 8 & 255] ^ TE2[s3 >>> 16 & 255] ^ TE3[s0 >>> 24] ^ k13;
      t2 = TE0[s2 & 255] ^ TE1[s3 >>> 8 & 255] ^ TE2[s0 >>> 16 & 255] ^ TE3[s1 >>> 24] ^ k14;
      t3 = TE0[s3 & 255] ^ TE1[s0 >>> 8 & 255] ^ TE2[s1 >>> 16 & 255] ^ TE3[s2 >>> 24] ^ k15;
      s0 = TE0[t0 & 255] ^ TE1[t1 >>> 8 & 255] ^ TE2[t2 >>> 16 & 255] ^ TE3[t3 >>> 24] ^ k16;
      s1 = TE0[t1 & 255] ^ TE1[t2 >>> 8 & 255] ^ TE2[t3 >>> 16 & 255] ^ TE3[t0 >>> 24] ^ k17;
      s2 = TE0[t2 & 255] ^ TE1[t3 >>> 8 & 255] ^ TE2[t0 >>> 16 & 255] ^ TE3[t1 >>> 24] ^ k18;
      s3 = TE0[t3 & 255] ^ TE1[t0 >>> 8 & 255] ^ TE2[t1 >>> 16 & 255] ^ TE3[t2 >>> 24] ^ k19;
      if (o > 20) {
        t0 = TE0[s0 & 255] ^ TE1[s1 >>> 8 & 255] ^ TE2[s2 >>> 16 & 255] ^ TE3[s3 >>> 24] ^ k20;
        t1 = TE0[s1 & 255] ^ TE1[s2 >>> 8 & 255] ^ TE2[s3 >>> 16 & 255] ^ TE3[s0 >>> 24] ^ k21;
        t2 = TE0[s2 & 255] ^ TE1[s3 >>> 8 & 255] ^ TE2[s0 >>> 16 & 255] ^ TE3[s1 >>> 24] ^ k22;
        t3 = TE0[s3 & 255] ^ TE1[s0 >>> 8 & 255] ^ TE2[s1 >>> 16 & 255] ^ TE3[s2 >>> 24] ^ k23;
        s0 = TE0[t0 & 255] ^ TE1[t1 >>> 8 & 255] ^ TE2[t2 >>> 16 & 255] ^ TE3[t3 >>> 24] ^ k24;
        s1 = TE0[t1 & 255] ^ TE1[t2 >>> 8 & 255] ^ TE2[t3 >>> 16 & 255] ^ TE3[t0 >>> 24] ^ k25;
        s2 = TE0[t2 & 255] ^ TE1[t3 >>> 8 & 255] ^ TE2[t0 >>> 16 & 255] ^ TE3[t1 >>> 24] ^ k26;
        s3 = TE0[t3 & 255] ^ TE1[t0 >>> 8 & 255] ^ TE2[t1 >>> 16 & 255] ^ TE3[t2 >>> 24] ^ k27;
      }
    }
    t0 = TE0[s0 & 255] ^ TE1[s1 >>> 8 & 255] ^ TE2[s2 >>> 16 & 255] ^ TE3[s3 >>> 24] ^ m0;
    t1 = TE0[s1 & 255] ^ TE1[s2 >>> 8 & 255] ^ TE2[s3 >>> 16 & 255] ^ TE3[s0 >>> 24] ^ m1;
    t2 = TE0[s2 & 255] ^ TE1[s3 >>> 8 & 255] ^ TE2[s0 >>> 16 & 255] ^ TE3[s1 >>> 24] ^ m2;
    t3 = TE0[s3 & 255] ^ TE1[s0 >>> 8 & 255] ^ TE2[s1 >>> 16 & 255] ^ TE3[s2 >>> 24] ^ m3;
    s0 = TE0[t0 & 255] ^ TE1[t1 >>> 8 & 255] ^ TE2[t2 >>> 16 & 255] ^ TE3[t3 >>> 24] ^ m4;
    s1 = TE0[t1 & 255] ^ TE1[t2 >>> 8 & 255] ^ TE2[t3 >>> 16 & 255] ^ TE3[t0 >>> 24] ^ m5;
    s2 = TE0[t2 & 255] ^ TE1[t3 >>> 8 & 255] ^ TE2[t0 >>> 16 & 255] ^ TE3[t1 >>> 24] ^ m6;
    s3 = TE0[t3 & 255] ^ TE1[t0 >>> 8 & 255] ^ TE2[t1 >>> 16 & 255] ^ TE3[t2 >>> 24] ^ m7;
    t0 = TE0[s0 & 255] ^ TE1[s1 >>> 8 & 255] ^ TE2[s2 >>> 16 & 255] ^ TE3[s3 >>> 24] ^ m8;
    t1 = TE0[s1 & 255] ^ TE1[s2 >>> 8 & 255] ^ TE2[s3 >>> 16 & 255] ^ TE3[s0 >>> 24] ^ m9;
    t2 = TE0[s2 & 255] ^ TE1[s3 >>> 8 & 255] ^ TE2[s0 >>> 16 & 255] ^ TE3[s1 >>> 24] ^ m10;
    t3 = TE0[s3 & 255] ^ TE1[s0 >>> 8 & 255] ^ TE2[s1 >>> 16 & 255] ^ TE3[s2 >>> 24] ^ m11;
    s0 = TE0[t0 & 255] ^ TE1[t1 >>> 8 & 255] ^ TE2[t2 >>> 16 & 255] ^ TE3[t3 >>> 24] ^ m12;
    s1 = TE0[t1 & 255] ^ TE1[t2 >>> 8 & 255] ^ TE2[t3 >>> 16 & 255] ^ TE3[t0 >>> 24] ^ m13;
    s2 = TE0[t2 & 255] ^ TE1[t3 >>> 8 & 255] ^ TE2[t0 >>> 16 & 255] ^ TE3[t1 >>> 24] ^ m14;
    s3 = TE0[t3 & 255] ^ TE1[t0 >>> 8 & 255] ^ TE2[t1 >>> 16 & 255] ^ TE3[t2 >>> 24] ^ m15;
    t0 = TE0[s0 & 255] ^ TE1[s1 >>> 8 & 255] ^ TE2[s2 >>> 16 & 255] ^ TE3[s3 >>> 24] ^ m16;
    t1 = TE0[s1 & 255] ^ TE1[s2 >>> 8 & 255] ^ TE2[s3 >>> 16 & 255] ^ TE3[s0 >>> 24] ^ m17;
    t2 = TE0[s2 & 255] ^ TE1[s3 >>> 8 & 255] ^ TE2[s0 >>> 16 & 255] ^ TE3[s1 >>> 24] ^ m18;
    t3 = TE0[s3 & 255] ^ TE1[s0 >>> 8 & 255] ^ TE2[s1 >>> 16 & 255] ^ TE3[s2 >>> 24] ^ m19;
    s0 = TE0[t0 & 255] ^ TE1[t1 >>> 8 & 255] ^ TE2[t2 >>> 16 & 255] ^ TE3[t3 >>> 24] ^ m20;
    s1 = TE0[t1 & 255] ^ TE1[t2 >>> 8 & 255] ^ TE2[t3 >>> 16 & 255] ^ TE3[t0 >>> 24] ^ m21;
    s2 = TE0[t2 & 255] ^ TE1[t3 >>> 8 & 255] ^ TE2[t0 >>> 16 & 255] ^ TE3[t1 >>> 24] ^ m22;
    s3 = TE0[t3 & 255] ^ TE1[t0 >>> 8 & 255] ^ TE2[t1 >>> 16 & 255] ^ TE3[t2 >>> 24] ^ m23;
    t0 = TE0[s0 & 255] ^ TE1[s1 >>> 8 & 255] ^ TE2[s2 >>> 16 & 255] ^ TE3[s3 >>> 24] ^ m24;
    t1 = TE0[s1 & 255] ^ TE1[s2 >>> 8 & 255] ^ TE2[s3 >>> 16 & 255] ^ TE3[s0 >>> 24] ^ m25;
    t2 = TE0[s2 & 255] ^ TE1[s3 >>> 8 & 255] ^ TE2[s0 >>> 16 & 255] ^ TE3[s1 >>> 24] ^ m26;
    t3 = TE0[s3 & 255] ^ TE1[s0 >>> 8 & 255] ^ TE2[s1 >>> 16 & 255] ^ TE3[s2 >>> 24] ^ m27;
    dst32[p] = src32[p] ^ (sbox[t0 & 255] | sbox[t1 >>> 8 & 255] << 8 | sbox[t2 >>> 16 & 255] << 16 | sbox[t3 >>> 24] << 24) ^ m28;
    dst32[p + 1] = src32[p + 1] ^ (sbox[t1 & 255] | sbox[t2 >>> 8 & 255] << 8 | sbox[t3 >>> 16 & 255] << 16 | sbox[t0 >>> 24] << 24) ^ m29;
    dst32[p + 2] = src32[p + 2] ^ (sbox[t2 & 255] | sbox[t3 >>> 8 & 255] << 8 | sbox[t0 >>> 16 & 255] << 16 | sbox[t1 >>> 24] << 24) ^ m30;
    dst32[p + 3] = src32[p + 3] ^ (sbox[t3 & 255] | sbox[t0 >>> 8 & 255] << 8 | sbox[t1 >>> 16 & 255] << 16 | sbox[t2 >>> 24] << 24) ^ m31;
  }
}
function ctrWordsXK(totalWords, isCtrLE, isCtr32, c0, c1, c2, c3, src32, dst32, n32) {
  let ctrNum = (isCtrLE ? c0 : byteSwap(c3)) >>> 0;
  if (n32 <= 8) {
    for (let p2 = 0; p2 < n32; p2 += 4) {
      if (isCtrLE)
        c0 = ctrNum;
      else
        c3 = byteSwap(ctrNum);
      aesEncBlockXK(c0, c1, c2, c3, totalWords);
      dst32[p2] = src32[p2] ^ BLK[0];
      dst32[p2 + 1] = src32[p2 + 1] ^ BLK[1];
      dst32[p2 + 2] = src32[p2 + 2] ^ BLK[2];
      dst32[p2 + 3] = src32[p2 + 3] ^ BLK[3];
      ctrNum = ctrNum + 1 >>> 0;
      if (!isCtr32 && !isCtrLE && ctrNum === 0) {
        const w2 = byteSwap(c2) + 1 >>> 0;
        c2 = byteSwap(w2);
        if (w2 === 0) {
          const w1 = byteSwap(c1) + 1 >>> 0;
          c1 = byteSwap(w1);
          if (w1 === 0)
            c0 = byteSwap(byteSwap(c0) + 1 >>> 0);
        }
      }
    }
    if (isCtrLE)
      c0 = ctrNum;
    else
      c3 = byteSwap(ctrNum);
    BLK[0] = c0;
    BLK[1] = c1;
    BLK[2] = c2;
    BLK[3] = c3;
    return;
  }
  const k0 = XK[0], k1 = XK[1], k2 = XK[2], k3 = XK[3];
  const k4 = XK[4], k5 = XK[5], k6 = XK[6], k7 = XK[7];
  const k8 = XK[8], k9 = XK[9], k10 = XK[10], k11 = XK[11];
  const o = totalWords - 32;
  const kb = isCtrLE ? k0 & 255 : k3 >>> 24;
  let r1_t0_base, r1_t1_part, r1_t2_part, r1_t3_part;
  if (isCtrLE) {
    const s1c = c1 ^ k1, s2c = c2 ^ k2, s3c = c3 ^ k3;
    r1_t0_base = TE1[s1c >>> 8 & 255] ^ TE2[s2c >>> 16 & 255] ^ TE3[s3c >>> 24] ^ k4;
    r1_t1_part = TE0[s1c & 255] ^ TE1[s2c >>> 8 & 255] ^ TE2[s3c >>> 16 & 255] ^ k5;
    r1_t2_part = TE0[s2c & 255] ^ TE1[s3c >>> 8 & 255] ^ TE3[s1c >>> 24] ^ k6;
    r1_t3_part = TE0[s3c & 255] ^ TE2[s1c >>> 16 & 255] ^ TE3[s2c >>> 24] ^ k7;
  } else {
    const s0c = c0 ^ k0, s1c = c1 ^ k1, s2c = c2 ^ k2;
    r1_t0_base = TE0[s0c & 255] ^ TE1[s1c >>> 8 & 255] ^ TE2[s2c >>> 16 & 255] ^ k4;
    r1_t1_part = TE0[s1c & 255] ^ TE1[s2c >>> 8 & 255] ^ TE3[s0c >>> 24] ^ k5;
    r1_t2_part = TE0[s2c & 255] ^ TE2[s0c >>> 16 & 255] ^ TE3[s1c >>> 24] ^ k6;
    r1_t3_part = TE1[s0c >>> 8 & 255] ^ TE2[s1c >>> 16 & 255] ^ TE3[s2c >>> 24] ^ k7;
  }
  let p = 0;
  while (p < n32) {
    const lo = ctrNum & 255;
    const remWords = 256 - lo << 2;
    const end = p + remWords < n32 ? p + remWords : n32;
    let t1i, t2i, t3i;
    if (isCtrLE) {
      const s0i = ctrNum ^ k0;
      t1i = r1_t1_part ^ TE3[s0i >>> 24];
      t2i = r1_t2_part ^ TE2[s0i >>> 16 & 255];
      t3i = r1_t3_part ^ TE1[s0i >>> 8 & 255];
    } else {
      const s3i = byteSwap(ctrNum) ^ k3;
      t1i = r1_t1_part ^ TE2[s3i >>> 16 & 255];
      t2i = r1_t2_part ^ TE1[s3i >>> 8 & 255];
      t3i = r1_t3_part ^ TE0[s3i & 255];
    }
    const u0_base = TE1[t1i >>> 8 & 255] ^ TE2[t2i >>> 16 & 255] ^ TE3[t3i >>> 24] ^ k8;
    const u1_base = TE0[t1i & 255] ^ TE1[t2i >>> 8 & 255] ^ TE2[t3i >>> 16 & 255] ^ k9;
    const u2_base = TE0[t2i & 255] ^ TE1[t3i >>> 8 & 255] ^ TE3[t1i >>> 24] ^ k10;
    const u3_base = TE0[t3i & 255] ^ TE2[t1i >>> 16 & 255] ^ TE3[t2i >>> 24] ^ k11;
    ctrChunkR12Univ(r1_t0_base, u0_base, u1_base, u2_base, u3_base, lo, kb, isCtrLE, src32, dst32, p, end, o);
    const blocksDone = end - p >>> 2;
    const nextCtr = ctrNum + blocksDone >>> 0;
    if (!isCtr32 && !isCtrLE && nextCtr < ctrNum) {
      const w2 = byteSwap(c2) + 1 >>> 0;
      c2 = byteSwap(w2);
      if (w2 === 0) {
        const w1 = byteSwap(c1) + 1 >>> 0;
        c1 = byteSwap(w1);
        if (w1 === 0)
          c0 = byteSwap(byteSwap(c0) + 1 >>> 0);
      }
      const s0c = c0 ^ k0, s1c = c1 ^ k1, s2c = c2 ^ k2;
      r1_t0_base = TE0[s0c & 255] ^ TE1[s1c >>> 8 & 255] ^ TE2[s2c >>> 16 & 255] ^ k4;
      r1_t1_part = TE0[s1c & 255] ^ TE1[s2c >>> 8 & 255] ^ TE3[s0c >>> 24] ^ k5;
      r1_t2_part = TE0[s2c & 255] ^ TE2[s0c >>> 16 & 255] ^ TE3[s1c >>> 24] ^ k6;
      r1_t3_part = TE1[s0c >>> 8 & 255] ^ TE2[s1c >>> 16 & 255] ^ TE3[s2c >>> 24] ^ k7;
    }
    ctrNum = nextCtr;
    p = end;
  }
  if (isCtrLE)
    c0 = ctrNum;
  else
    c3 = byteSwap(ctrNum);
  BLK[0] = c0;
  BLK[1] = c1;
  BLK[2] = c2;
  BLK[3] = c3;
}
function ctrCoreXK(totalWords, isCtrLE, isCtr32, c0, c1, c2, c3, src, dst) {
  const len = src.length;
  const full = len - len % BLOCK_SIZE2;
  if (full > 0) {
    if (isLE && ((src.byteOffset | dst.byteOffset) & 3) === 0) {
      let off = 0;
      while (off < full) {
        const chunk = full - off > MAX_ALIGNED_CHUNK ? MAX_ALIGNED_CHUNK : full - off;
        const n32 = chunk >>> 2;
        const s32 = new Int32Array(src.buffer, src.byteOffset + off, n32);
        const d32 = new Int32Array(dst.buffer, dst.byteOffset + off, n32);
        ctrWordsXK(totalWords, isCtrLE, isCtr32, c0, c1, c2, c3, s32, d32, n32);
        c0 = BLK[0];
        c1 = BLK[1];
        c2 = BLK[2];
        c3 = BLK[3];
        off += chunk;
      }
    } else {
      try {
        let off = 0;
        while (off < full) {
          const chunk = full - off > 4096 ? 4096 : full - off;
          const n32 = chunk >>> 2;
          for (let i = 0, p = off; i < n32; i++, p += 4)
            IO_CHUNK[i] = le32(src, p);
          ctrWordsXK(totalWords, isCtrLE, isCtr32, c0, c1, c2, c3, IO_CHUNK, IO_CHUNK, n32);
          c0 = BLK[0];
          c1 = BLK[1];
          c2 = BLK[2];
          c3 = BLK[3];
          for (let i = 0, p = off; i < n32; i++, p += 4)
            putLE32(dst, p, IO_CHUNK[i]);
          off += chunk;
        }
      } finally {
        IO_CHUNK.fill(0);
      }
    }
  }
  if (full < len) {
    aesEncBlockXK(c0, c1, c2, c3, totalWords);
    try {
      putLE32(CTR_TAIL, 0, BLK[0]);
      putLE32(CTR_TAIL, 4, BLK[1]);
      putLE32(CTR_TAIL, 8, BLK[2]);
      putLE32(CTR_TAIL, 12, BLK[3]);
      for (let i = full, pos = 0; i < len; i++, pos++)
        dst[i] = src[i] ^ CTR_TAIL[pos];
    } finally {
      CTR_TAIL.fill(0);
    }
  }
  BLK[0] = c0;
  BLK[1] = c1;
  BLK[2] = c2;
  BLK[3] = c3;
}
function feedAeadLengths(wipeLen, aadLen, dataLen, rev) {
  const aBits = aadLen * 8;
  const dBits = dataLen * 8;
  const ahi = Math.floor(aBits / 4294967296) | 0;
  const alo = aBits | 0;
  const dhi = Math.floor(dBits / 4294967296) | 0;
  const dlo = dBits | 0;
  if (rev)
    _ghashScratchWord(wipeLen, dhi, dlo, ahi, alo);
  else
    _ghashScratchWord(wipeLen, ahi, alo, dhi, dlo);
}
var BLOCK_SIZE2, POLY, sbox, rotr32_8, rotl32_8, genEncT, TE0, TE1, TE2, TE3, xPowers, XK, BLK, IO_CHUNK, CTR_TAIL, AEAD_TAG, le32, putLE32, subWord, MAX_ALIGNED_CHUNK, gcm;
var init_aes = __esm({
  "../node_modules/@noble/ciphers/aes.js"() {
    init_shim();
    init_polyval();
    init_utils2();
    BLOCK_SIZE2 = 16;
    POLY = 283;
    sbox = /* @__PURE__ */ (() => {
      const t = new Uint8Array(256);
      for (let i = 0, x = 1; i < 256; i++, x ^= mul2(x))
        t[i] = x;
      const box = new Uint8Array(256);
      box[0] = 99;
      for (let i = 0; i < 255; i++) {
        let x = t[255 - i];
        x |= x << 8;
        box[t[i]] = (x ^ x >> 4 ^ x >> 5 ^ x >> 6 ^ x >> 7 ^ 99) & 255;
      }
      clean2(t);
      return box;
    })();
    rotr32_8 = (n) => n << 24 | n >>> 8;
    rotl32_8 = (n) => n << 8 | n >>> 24;
    genEncT = (shift) => {
      const t = new Int32Array(256);
      for (let i = 0; i < 256; i++) {
        const s = sbox[i];
        let v = mul(s, 3) << 24 | s << 16 | s << 8 | mul(s, 2);
        for (let k = 0; k < shift; k++)
          v = rotl32_8(v);
        t[i] = v;
      }
      return t;
    };
    TE0 = /* @__PURE__ */ genEncT(0);
    TE1 = /* @__PURE__ */ genEncT(1);
    TE2 = /* @__PURE__ */ genEncT(2);
    TE3 = /* @__PURE__ */ genEncT(3);
    xPowers = /* @__PURE__ */ (() => {
      const p = new Uint8Array(16);
      for (let i = 0, x = 1; i < 16; i++, x = mul2(x))
        p[i] = x;
      return p;
    })();
    XK = /* @__PURE__ */ new Int32Array(60);
    BLK = /* @__PURE__ */ new Int32Array(4);
    IO_CHUNK = /* @__PURE__ */ new Int32Array(1024);
    CTR_TAIL = /* @__PURE__ */ new Uint8Array(BLOCK_SIZE2);
    AEAD_TAG = /* @__PURE__ */ new Uint8Array(BLOCK_SIZE2);
    le32 = (b, i) => b[i] | b[i + 1] << 8 | b[i + 2] << 16 | b[i + 3] << 24;
    putLE32 = (o, i, v) => {
      o[i] = v;
      o[i + 1] = v >>> 8;
      o[i + 2] = v >>> 16;
      o[i + 3] = v >>> 24;
    };
    subWord = (w) => sbox[w & 255] | sbox[w >>> 8 & 255] << 8 | sbox[w >>> 16 & 255] << 16 | sbox[w >>> 24] << 24;
    MAX_ALIGNED_CHUNK = 1073741824;
    gcm = /* @__PURE__ */ wrapCipher({ blockSize: 16, nonceLength: 12, tagLength: 16, withAAD: true, varSizeNonce: true }, function aesgcm(key, nonce, AAD, ...extra) {
      _checkExtraAAD(extra, true);
      if (nonce.length < 8)
        throw new Error("aes/gcm: invalid nonce length");
      const tagLength = 16;
      const is96 = nonce.length === 12;
      function initGcm(tw, dataLen) {
        const aadLen = AAD ? AAD.length : 0;
        aesEncBlockXK(0, 0, 0, 0, tw);
        const macLen = is96 ? dataLen + aadLen : dataLen + aadLen + nonce.length;
        const wipeLen = _ghashScratchInit(byteSwap(BLK[0]), byteSwap(BLK[1]), byteSwap(BLK[2]), byteSwap(BLK[3]), macLen);
        let j0;
        let j1;
        let j2;
        let j3;
        if (is96) {
          j0 = le32(nonce, 0);
          j1 = le32(nonce, 4);
          j2 = le32(nonce, 8);
          j3 = 16777216;
        } else {
          _ghashScratchUpdate(wipeLen, nonce, false);
          const nb = nonce.length * 8;
          _ghashScratchWord(wipeLen, 0, 0, Math.floor(nb / 4294967296) | 0, nb | 0);
          const st = _ghashScratchState();
          j0 = byteSwap(st[0]);
          j1 = byteSwap(st[1]);
          j2 = byteSwap(st[2]);
          j3 = byteSwap(st[3]);
          _ghashScratchReset();
        }
        aesEncBlockXK(j0, j1, j2, j3, tw);
        const tm0 = byteSwap(BLK[0]);
        const tm1 = byteSwap(BLK[1]);
        const tm2 = byteSwap(BLK[2]);
        const tm3 = byteSwap(BLK[3]);
        const c3 = byteSwap(byteSwap(j3) + 1 >>> 0);
        return { wipeLen, aadLen, j0, j1, j2, c3, tm0, tm1, tm2, tm3 };
      }
      return {
        encrypt(plaintext) {
          const len = plaintext.length;
          let wipeLen = 0;
          try {
            const tw = expandKeyInto(key, XK);
            const out = new Uint8Array(len + tagLength);
            const g = initGcm(tw, len);
            wipeLen = g.wipeLen;
            const ct = out.subarray(0, len);
            ctrCoreXK(tw, false, true, g.j0, g.j1, g.j2, g.c3, plaintext, ct);
            if (AAD && g.aadLen)
              _ghashScratchUpdate(wipeLen, AAD, false);
            if (len)
              _ghashScratchUpdate(wipeLen, ct, false);
            feedAeadLengths(wipeLen, g.aadLen, len, false);
            _ghashScratchDigest(out, len, g.tm0, g.tm1, g.tm2, g.tm3, false);
            return out;
          } finally {
            XK.fill(0);
            BLK.fill(0);
            if (wipeLen)
              _ghashScratchWipe(wipeLen);
          }
        },
        decrypt(ciphertext) {
          const data = ciphertext.subarray(0, -tagLength);
          const passedTag = ciphertext.subarray(-tagLength);
          const len = data.length;
          let wipeLen = 0;
          try {
            const tw = expandKeyInto(key, XK);
            const g = initGcm(tw, len);
            wipeLen = g.wipeLen;
            if (AAD && g.aadLen)
              _ghashScratchUpdate(wipeLen, AAD, false);
            if (len)
              _ghashScratchUpdate(wipeLen, data, false);
            feedAeadLengths(wipeLen, g.aadLen, len, false);
            _ghashScratchDigest(AEAD_TAG, 0, g.tm0, g.tm1, g.tm2, g.tm3, false);
            if (!equalBytes(AEAD_TAG, passedTag))
              throw new Error("aes-gcm: invalid tag");
            const out = new Uint8Array(len);
            ctrCoreXK(tw, false, true, g.j0, g.j1, g.j2, g.c3, data, out);
            return out;
          } finally {
            XK.fill(0);
            BLK.fill(0);
            AEAD_TAG.fill(0);
            if (wipeLen)
              _ghashScratchWipe(wipeLen);
          }
        }
      };
    });
  }
});

// ../node_modules/@noble/hashes/pbkdf2.js
function pbkdf2Init(hash, _password, _salt, _opts) {
  ahash(hash);
  const opts = checkOpts({ dkLen: 32, asyncTick: 10 }, _opts, "opts", ["c"]);
  const { c, dkLen, asyncTick } = opts;
  anumber(c, "c");
  anumber(dkLen, "dkLen");
  anumber(asyncTick, "asyncTick");
  if (c < 1)
    throw new Error('"c" (iterations) must be >= 1');
  if (dkLen < 1)
    throw new RangeError('"dkLen" must be >= 1');
  if (dkLen > (2 ** 32 - 1) * hash.outputLen)
    throw new RangeError("derived key too long");
  _checkOutputLength(dkLen, "dkLen");
  const p = kdfInputToBytes(_password, "password");
  try {
    const s = kdfInputToBytes(_salt, "salt");
    try {
      const DK = new Uint8Array(dkLen);
      const { iHash, oHash, outputLen } = hmac.create(hash, p);
      const u = new Uint8Array(outputLen);
      const eng = pbkdf2Engine(iHash, oHash, s, u);
      return { c, dkLen, asyncTick, DK, outputLen, eng };
    } finally {
      if (typeof _salt === "string")
        clean(s);
    }
  } finally {
    if (typeof _password === "string")
      clean(p);
  }
}
function pbkdf2Engine(iHash, oHash, salt, u) {
  const counter = new Uint8Array(4);
  const view = createView(counter);
  const salted = iHash._cloneInto().update(salt);
  const work = oHash._cloneInto();
  const iClone = iHash._cloneInto;
  const oClone = oHash._cloneInto;
  return {
    u1: (ti, Ti) => {
      view.setInt32(0, ti, false);
      salted._cloneInto(work).update(counter).digestInto(u);
      oHash._cloneInto(work).update(u).digestInto(u);
      Ti.set(u.subarray(0, Ti.length));
    },
    // Whole `F` inner loop for the sync variant: one optimized function owns the hot loop.
    rounds: (c, Ti) => {
      for (let ui = 1; ui < c; ui++) {
        iClone.call(iHash, work).update(u).digestInto(u);
        oClone.call(oHash, work).update(u).digestInto(u);
        for (let i = 0; i < Ti.length; i++)
          Ti[i] ^= u[i];
      }
    },
    output: (DK) => {
      iHash.destroy();
      oHash.destroy();
      salted.destroy();
      work.destroy();
      clean(u);
      return DK;
    }
  };
}
function pbkdf2(hash, password, salt, opts) {
  const { c, dkLen, DK, outputLen, eng } = pbkdf2Init(hash, password, salt, opts);
  for (let ti = 1, pos = 0; pos < dkLen; ti++, pos += outputLen) {
    const Ti = DK.subarray(pos, pos + outputLen);
    eng.u1(ti, Ti);
    eng.rounds(c, Ti);
  }
  return eng.output(DK);
}
var init_pbkdf2 = __esm({
  "../node_modules/@noble/hashes/pbkdf2.js"() {
    init_shim();
    init_hmac();
    init_utils();
  }
});

// ../node_modules/@midnightntwrk/midnight-js-level-private-state-provider/dist/index.js
var dist_exports = {};
__export(dist_exports, {
  DEFAULT_CONFIG: () => DEFAULT_CONFIG,
  StorageEncryption: () => StorageEncryption,
  StoredSigningKeyFormatError: () => StoredSigningKeyFormatError,
  decryptValue: () => decryptValue,
  levelPrivateStateProvider: () => levelPrivateStateProvider,
  migrateToAccountScoped: () => migrateToAccountScoped
});
var import_buffer3, import_level, RESTORED_PROTOTYPES, isArrayIndex2, child, assertNoDroppedProperties, walk3, assertSerializablePrivateState, AUTH_TAG_LENGTH$2, NobleCryptoBackend, AUTH_TAG_LENGTH$1, WebCryptoCryptoBackend, isWebCryptoAvailable, resolveCryptoBackend, KEY_LENGTH, IV_LENGTH, AUTH_TAG_LENGTH, SALT_LENGTH, PBKDF2_ITERATIONS_V1, PBKDF2_ITERATIONS_V2, ENCRYPTION_VERSION_V1, ENCRYPTION_VERSION_V2, CURRENT_ENCRYPTION_VERSION, VERSION_PREFIX_LENGTH, HEADER_LENGTH, extractEncryptedComponents, getIterationsForVersion, deriveEncryptionKey, constantTimeBufferEqual, timingSafeEqual, StorageEncryption, readEmbeddedSalt, getPasswordFromProvider, decryptValue, LEGACY_SIGNING_KEY, StoredSigningKeyFormatError, readStoredSigningKey, MN_LDB_DEFAULT_DB_NAME, MN_LDB_DEFAULT_PRIS_STORE_NAME, MN_LDB_DEFAULT_KEY_STORE_NAME, DEFAULT_CONFIG, ACCOUNT_ID_HASH_LENGTH, hashAccountId, storedAddress, getScopedLevelName, defaultLevelFactory, dbAccessQueues, withDbLock, describeOpenFailure, openDatabase, closeDatabase, withSubLevel, METADATA_KEY, DEFAULT_MAX_ROTATION_ENTRIES, PROCESS_KEY, computePasswordFingerprint, encryptionCache, KEY_CHECK_PLAINTEXT, readMetadata, findEncryptedRecord, resolveStoreSalt, isWrongKeyError, verifyKeyCheck, verifyPasswordOpensRecord, resolveEncryption, invalidateEncryptionCacheForDb, rotateStorePassword, subLevelMaybeGet, getAllEntries, CURRENT_EXPORT_VERSION, SUPPORTED_EXPORT_VERSIONS, EXPECTED_SALT_LENGTH, validateExportPassword, validateSigningKeyExportPassword, validateImportPassword, validateSalt, validateSigningKeyAddress, validateSigningKeyValue, BROWSER_WARNING_KEY, isBrowserEnvironment, getSessionStorage, showBrowserWarning, levelPrivateStateProvider, migrateSublevel, migrateToAccountScoped;
var init_dist5 = __esm({
  "../node_modules/@midnightntwrk/midnight-js-level-private-state-provider/dist/index.js"() {
    init_shim();
    init_errors();
    init_dist();
    init_dist3();
    init_hmac();
    init_sha2();
    init_utils();
    import_buffer3 = __toESM(require_buffer2(), 1);
    import_level = __toESM(require_browser2(), 1);
    init_dist4();
    init_aes();
    init_pbkdf2();
    RESTORED_PROTOTYPES = /* @__PURE__ */ new Set([
      Date.prototype,
      RegExp.prototype,
      URL.prototype,
      Int8Array.prototype,
      Uint8Array.prototype,
      Uint8ClampedArray.prototype,
      Int16Array.prototype,
      Uint16Array.prototype,
      Int32Array.prototype,
      Uint32Array.prototype,
      Float32Array.prototype,
      Float64Array.prototype,
      import_buffer3.Buffer.prototype
    ]);
    isArrayIndex2 = (key) => String(Number.parseInt(key, 10)) === key;
    child = (path, segment) => path === PRIVATE_STATE_ROOT_PATH ? segment : `${path}${segment.startsWith("[") ? "" : "."}${segment}`;
    assertNoDroppedProperties = (value, path, stateId, survives) => {
      if (Object.getOwnPropertySymbols(value).length > 0) {
        throw new PrivateStateSerializationError(path, "symbol_keyed_property", stateId);
      }
      for (const key of Object.getOwnPropertyNames(value)) {
        const descriptor = Object.getOwnPropertyDescriptor(value, key);
        if (descriptor !== void 0 && !survives(key, descriptor)) {
          throw new PrivateStateSerializationError(child(path, key), "dropped_property", stateId);
        }
      }
    };
    walk3 = (value, path, stateId, visited) => {
      if (typeof value === "function") {
        throw new PrivateStateSerializationError(path, "function", stateId);
      }
      if (typeof value === "symbol") {
        throw new PrivateStateSerializationError(path, "symbol", stateId);
      }
      if (value === null || typeof value !== "object") {
        return;
      }
      if (visited.has(value)) {
        return;
      }
      visited.add(value);
      if (value instanceof ArrayBuffer || value instanceof DataView) {
        throw new PrivateStateSerializationError(path, "binary_buffer", stateId);
      }
      const prototype = Object.getPrototypeOf(value);
      if (RESTORED_PROTOTYPES.has(prototype)) {
        if (value instanceof Date && Number.isNaN(value.valueOf())) {
          throw new PrivateStateSerializationError(path, "invalid_date", stateId);
        }
        assertNoDroppedProperties(value, path, stateId, (key, descriptor) => ArrayBuffer.isView(value) && isArrayIndex2(key) || !descriptor.enumerable && typeof descriptor.value !== "function");
        return;
      }
      if (Array.isArray(value) && prototype === Array.prototype) {
        for (let index = 0; index < value.length; index += 1) {
          if (!(index in value)) {
            throw new PrivateStateSerializationError(path, "sparse_array", stateId);
          }
          walk3(value[index], child(path, `[${index}]`), stateId, visited);
        }
        assertNoDroppedProperties(value, path, stateId, (key) => key === "length" || isArrayIndex2(key));
        return;
      }
      if (value instanceof Map && prototype === Map.prototype) {
        let index = 0;
        for (const [key, element] of value.entries()) {
          walk3(key, child(path, `[key ${index}]`), stateId, visited);
          walk3(element, child(path, `[value ${index}]`), stateId, visited);
          index += 1;
        }
        assertNoDroppedProperties(value, path, stateId, () => false);
        return;
      }
      if (value instanceof Set && prototype === Set.prototype) {
        let index = 0;
        for (const element of value.values()) {
          walk3(element, child(path, `[value ${index}]`), stateId, visited);
          index += 1;
        }
        assertNoDroppedProperties(value, path, stateId, () => false);
        return;
      }
      if (prototype !== Object.prototype && prototype !== null) {
        throw new PrivateStateSerializationError(path, "class_instance", stateId);
      }
      assertNoDroppedProperties(value, path, stateId, (_key, descriptor) => descriptor.enumerable === true);
      for (const [key, element] of Object.entries(value)) {
        walk3(element, child(path, key), stateId, visited);
      }
    };
    assertSerializablePrivateState = (state, privateStateId) => {
      walk3(state, PRIVATE_STATE_ROOT_PATH, privateStateId, /* @__PURE__ */ new WeakSet());
    };
    AUTH_TAG_LENGTH$2 = 16;
    NobleCryptoBackend = class {
      randomBytes(length) {
        return randomBytes(length);
      }
      async sha256(data) {
        return sha256(data);
      }
      async pbkdf2(password, salt, iterations, keyLength) {
        return pbkdf2(sha256, password, salt, {
          c: iterations,
          dkLen: keyLength
        });
      }
      async aesGcmEncrypt(key, iv, plaintext) {
        const encryptedWithTag = gcm(key, iv).encrypt(plaintext);
        const ciphertext = encryptedWithTag.slice(0, encryptedWithTag.length - AUTH_TAG_LENGTH$2);
        const authTag = encryptedWithTag.slice(encryptedWithTag.length - AUTH_TAG_LENGTH$2);
        return { ciphertext, authTag };
      }
      async aesGcmDecrypt(key, iv, ciphertext, authTag) {
        const combined = new Uint8Array(ciphertext.length + authTag.length);
        combined.set(ciphertext, 0);
        combined.set(authTag, ciphertext.length);
        return gcm(key, iv).decrypt(combined);
      }
    };
    AUTH_TAG_LENGTH$1 = 16;
    WebCryptoCryptoBackend = class {
      randomBytes(length) {
        return globalThis.crypto.getRandomValues(new Uint8Array(length));
      }
      async sha256(data) {
        const hashBuffer = await globalThis.crypto.subtle.digest("SHA-256", data);
        return new Uint8Array(hashBuffer);
      }
      async pbkdf2(password, salt, iterations, keyLength) {
        const baseKey = await globalThis.crypto.subtle.importKey("raw", password, "PBKDF2", false, ["deriveBits"]);
        const derived = await globalThis.crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations, hash: "SHA-256" }, baseKey, keyLength * 8);
        return new Uint8Array(derived);
      }
      async aesGcmEncrypt(key, iv, plaintext) {
        const cryptoKey = await globalThis.crypto.subtle.importKey("raw", key, "AES-GCM", false, ["encrypt"]);
        const result = await globalThis.crypto.subtle.encrypt({ name: "AES-GCM", iv, tagLength: AUTH_TAG_LENGTH$1 * 8 }, cryptoKey, plaintext);
        const resultBytes = new Uint8Array(result);
        const ciphertext = resultBytes.slice(0, resultBytes.length - AUTH_TAG_LENGTH$1);
        const authTag = resultBytes.slice(resultBytes.length - AUTH_TAG_LENGTH$1);
        return { ciphertext, authTag };
      }
      async aesGcmDecrypt(key, iv, ciphertext, authTag) {
        const cryptoKey = await globalThis.crypto.subtle.importKey("raw", key, "AES-GCM", false, ["decrypt"]);
        const combined = new Uint8Array(ciphertext.length + authTag.length);
        combined.set(ciphertext, 0);
        combined.set(authTag, ciphertext.length);
        const result = await globalThis.crypto.subtle.decrypt({ name: "AES-GCM", iv, tagLength: AUTH_TAG_LENGTH$1 * 8 }, cryptoKey, combined);
        return new Uint8Array(result);
      }
    };
    isWebCryptoAvailable = () => typeof globalThis.crypto !== "undefined" && typeof globalThis.crypto.subtle !== "undefined";
    resolveCryptoBackend = (preference) => {
      if (preference === "noble") {
        return new NobleCryptoBackend();
      }
      if (preference === "webcrypto") {
        if (!isWebCryptoAvailable()) {
          throw new EnvironmentUnsupportedError("Web Crypto API is not available. Use the 'noble' crypto backend or run in a secure context (HTTPS or localhost).");
        }
        return new WebCryptoCryptoBackend();
      }
      if (isWebCryptoAvailable()) {
        return new WebCryptoCryptoBackend();
      }
      return new NobleCryptoBackend();
    };
    KEY_LENGTH = 32;
    IV_LENGTH = 12;
    AUTH_TAG_LENGTH = 16;
    SALT_LENGTH = 32;
    PBKDF2_ITERATIONS_V1 = 1e5;
    PBKDF2_ITERATIONS_V2 = 6e5;
    ENCRYPTION_VERSION_V1 = 1;
    ENCRYPTION_VERSION_V2 = 2;
    CURRENT_ENCRYPTION_VERSION = ENCRYPTION_VERSION_V2;
    VERSION_PREFIX_LENGTH = 1;
    HEADER_LENGTH = VERSION_PREFIX_LENGTH + SALT_LENGTH + IV_LENGTH + AUTH_TAG_LENGTH;
    extractEncryptedComponents = (data) => {
      if (data.length < HEADER_LENGTH) {
        throw new PrivateStateDecryptionError("Invalid encrypted data: too short", "malformed");
      }
      const version = data[0];
      if (version !== ENCRYPTION_VERSION_V1 && version !== ENCRYPTION_VERSION_V2) {
        throw new PrivateStateDecryptionError(`Unsupported encryption version: ${version}`, "malformed");
      }
      return {
        version,
        salt: data.subarray(VERSION_PREFIX_LENGTH, VERSION_PREFIX_LENGTH + SALT_LENGTH),
        iv: data.subarray(VERSION_PREFIX_LENGTH + SALT_LENGTH, VERSION_PREFIX_LENGTH + SALT_LENGTH + IV_LENGTH),
        authTag: data.subarray(VERSION_PREFIX_LENGTH + SALT_LENGTH + IV_LENGTH, VERSION_PREFIX_LENGTH + SALT_LENGTH + IV_LENGTH + AUTH_TAG_LENGTH),
        encrypted: data.subarray(HEADER_LENGTH)
      };
    };
    getIterationsForVersion = (version) => {
      switch (version) {
        case ENCRYPTION_VERSION_V1:
          return PBKDF2_ITERATIONS_V1;
        case ENCRYPTION_VERSION_V2:
          return PBKDF2_ITERATIONS_V2;
        default:
          throw new PrivateStateDecryptionError(`Unsupported encryption version: ${version}`, "malformed");
      }
    };
    deriveEncryptionKey = async (backend, password, salt, iterations) => {
      const passwordBytes = new TextEncoder().encode(password);
      return backend.pbkdf2(passwordBytes, salt, iterations, KEY_LENGTH);
    };
    constantTimeBufferEqual = (aBuf, bBuf) => {
      if (aBuf.length !== bBuf.length) {
        throw new InvariantViolationError("Input buffers must have the same byte length");
      }
      let result = 0;
      for (let i = 0; i < aBuf.length; i++) {
        result |= aBuf[i] ^ bBuf[i];
      }
      return result === 0;
    };
    timingSafeEqual = (a, b) => {
      const aBuf = import_buffer3.Buffer.isBuffer(a) ? a : import_buffer3.Buffer.from(a);
      const bBuf = import_buffer3.Buffer.isBuffer(b) ? b : import_buffer3.Buffer.from(b);
      return constantTimeBufferEqual(aBuf, bBuf);
    };
    StorageEncryption = class _StorageEncryption {
      encryptionKey;
      salt;
      backend;
      constructor(encryptionKey, salt, backend) {
        this.encryptionKey = encryptionKey;
        this.salt = salt;
        this.backend = backend;
      }
      static async create(password, options) {
        const backend = resolveCryptoBackend(options?.cryptoBackend);
        const salt = options?.existingSalt ? new Uint8Array(options.existingSalt) : backend.randomBytes(SALT_LENGTH);
        const encryptionKey = await deriveEncryptionKey(backend, password, salt, PBKDF2_ITERATIONS_V2);
        return new _StorageEncryption(encryptionKey, salt, backend);
      }
      async verifyPassword(password) {
        const candidateKey = await deriveEncryptionKey(this.backend, password, this.salt, PBKDF2_ITERATIONS_V2);
        return timingSafeEqual(candidateKey, this.encryptionKey);
      }
      async encrypt(data) {
        const plaintext = new TextEncoder().encode(data);
        const iv = this.backend.randomBytes(IV_LENGTH);
        const { ciphertext, authTag } = await this.backend.aesGcmEncrypt(this.encryptionKey, iv, plaintext);
        const version = new Uint8Array([CURRENT_ENCRYPTION_VERSION]);
        const result = import_buffer3.Buffer.concat([version, this.salt, iv, authTag, ciphertext]);
        return result.toString("base64");
      }
      async decrypt(encryptedData) {
        const data = import_buffer3.Buffer.from(encryptedData, "base64");
        const { version, salt, iv, authTag, encrypted } = extractEncryptedComponents(data);
        if (version === ENCRYPTION_VERSION_V1) {
          throw new InvalidArgumentError("V1 encrypted data requires password for decryption. Use decryptWithPassword() instead.");
        }
        if (!timingSafeEqual(import_buffer3.Buffer.from(this.salt), salt)) {
          throw new PrivateStateDecryptionError("Salt mismatch: data was encrypted with a different password", "wrong-key");
        }
        return this.authenticatedDecrypt(this.encryptionKey, iv, encrypted, authTag);
      }
      async decryptWithPassword(encryptedData, password) {
        const data = import_buffer3.Buffer.from(encryptedData, "base64");
        const { version, salt, iv, authTag, encrypted } = extractEncryptedComponents(data);
        if (!timingSafeEqual(import_buffer3.Buffer.from(this.salt), salt)) {
          throw new PrivateStateDecryptionError("Salt mismatch: data was encrypted with a different password", "wrong-key");
        }
        const iterations = getIterationsForVersion(version);
        const decryptionKey = version === CURRENT_ENCRYPTION_VERSION ? this.encryptionKey : await deriveEncryptionKey(this.backend, password, salt, iterations);
        return this.authenticatedDecrypt(decryptionKey, iv, encrypted, authTag);
      }
      async authenticatedDecrypt(key, iv, encrypted, authTag) {
        try {
          const decrypted = await this.backend.aesGcmDecrypt(key, iv, encrypted, authTag);
          return import_buffer3.Buffer.from(decrypted).toString("utf-8");
        } catch (cause) {
          throw new PrivateStateDecryptionError("Decryption failed: the data was encrypted with a different key or was modified", "wrong-key", { cause });
        }
      }
      static isEncrypted(data) {
        const buffer = import_buffer3.Buffer.from(data, "base64");
        const version = buffer[0];
        return buffer.length >= HEADER_LENGTH && (version === ENCRYPTION_VERSION_V1 || version === ENCRYPTION_VERSION_V2);
      }
      static getVersion(encryptedData) {
        const buffer = import_buffer3.Buffer.from(encryptedData, "base64");
        if (buffer.length < 1) {
          throw new PrivateStateDecryptionError("Invalid encrypted data: too short", "malformed");
        }
        return buffer[0];
      }
      getSalt() {
        return import_buffer3.Buffer.from(this.salt);
      }
    };
    readEmbeddedSalt = (encryptedData) => import_buffer3.Buffer.from(extractEncryptedComponents(import_buffer3.Buffer.from(encryptedData, "base64")).salt);
    getPasswordFromProvider = async (provider) => {
      const password = await provider();
      validatePassword(password);
      return password;
    };
    decryptValue = async (encryptedValue, encryption, password) => {
      if (!StorageEncryption.isEncrypted(encryptedValue)) {
        throw new PrivateStateDecryptionError("Unrecognized or unencrypted data encountered during decryption", "malformed");
      }
      const version = StorageEncryption.getVersion(encryptedValue);
      if (version === 1) {
        return encryption.decryptWithPassword(encryptedValue, password);
      }
      return encryption.decrypt(encryptedValue);
    };
    LEGACY_SIGNING_KEY = /^[0-9a-fA-F]{64}$/;
    StoredSigningKeyFormatError = class extends MidnightJsError {
      code = PROVIDER_ERROR_CODES.STORED_SIGNING_KEY_INVALID;
      category = PROVIDER_ERROR_CATEGORIES[PROVIDER_ERROR_CODES.STORED_SIGNING_KEY_INVALID];
      contractAddress;
      constructor(contractAddress) {
        super(`The signing key stored for contract '${contractAddress}' is not a valid signing key. Store a valid key with setSigningKey(address, { tag, value }), or delete the entry with removeSigningKey(address).`);
        this.name = "StoredSigningKeyFormatError";
        this.contractAddress = contractAddress;
      }
    };
    readStoredSigningKey = (stored, contractAddress) => {
      if (isValidSigningKey(stored)) {
        return stored;
      }
      if (typeof stored === "string" && LEGACY_SIGNING_KEY.test(stored)) {
        return { tag: "schnorr", value: stored };
      }
      throw new StoredSigningKeyFormatError(contractAddress);
    };
    MN_LDB_DEFAULT_DB_NAME = "midnight-level-db";
    MN_LDB_DEFAULT_PRIS_STORE_NAME = "private-states";
    MN_LDB_DEFAULT_KEY_STORE_NAME = "signing-keys";
    DEFAULT_CONFIG = {
      /**
       * The name of the database.
       */
      midnightDbName: MN_LDB_DEFAULT_DB_NAME,
      /**
       * The name of the "level" on which to store private state.
       */
      privateStateStoreName: MN_LDB_DEFAULT_PRIS_STORE_NAME,
      /**
       * The name of the "level" on which to store signing keys.
       */
      signingKeyStoreName: MN_LDB_DEFAULT_KEY_STORE_NAME
    };
    registerCustom({
      isApplicable: (v) => v instanceof import_buffer3.Buffer,
      serialize: (v) => v.toString("hex"),
      deserialize: (v) => import_buffer3.Buffer.from(v, "hex")
    }, "buffer");
    ACCOUNT_ID_HASH_LENGTH = 32;
    hashAccountId = (accountId) => {
      const data = new TextEncoder().encode(accountId);
      return bytesToHex(sha256(data)).substring(0, ACCOUNT_ID_HASH_LENGTH);
    };
    storedAddress = (address) => address.toLowerCase();
    getScopedLevelName = (baseLevelName, accountId) => {
      const hashedAccountId = hashAccountId(accountId);
      return `${baseLevelName}:${hashedAccountId}`;
    };
    defaultLevelFactory = (dbName) => new import_level.Level(dbName, { createIfMissing: true });
    dbAccessQueues = /* @__PURE__ */ new Map();
    withDbLock = async (dbName, operation) => {
      const pending = dbAccessQueues.get(dbName);
      const current = pending === void 0 ? operation() : pending.then(operation);
      const settled = current.then(() => void 0, () => void 0);
      dbAccessQueues.set(dbName, settled);
      try {
        return await current;
      } finally {
        if (dbAccessQueues.get(dbName) === settled) {
          dbAccessQueues.delete(dbName);
        }
      }
    };
    describeOpenFailure = (error) => {
      if (!(error instanceof Error)) {
        return "Unknown error";
      }
      return error.cause instanceof Error ? error.cause.message : error.message;
    };
    openDatabase = async (ctx) => {
      const level = ctx.createLevel(ctx.dbName);
      try {
        await level.open();
        return level;
      } catch (error) {
        throw new PrivateStateStorageError(`Failed to open private state database "${ctx.dbName}": ${describeOpenFailure(error)}. Possible causes: another process holds the database, insufficient file permissions, or a corrupted store.`, { cause: error });
      }
    };
    closeDatabase = async (subLevel, level) => {
      try {
        await subLevel.close();
      } finally {
        await level.close();
      }
    };
    withSubLevel = (ctx, levelName, thunk) => withDbLock(ctx.dbName, async () => {
      const level = await openDatabase(ctx);
      const subLevel = level.sublevel(levelName, {
        valueEncoding: "utf-8"
      });
      let result;
      try {
        await subLevel.open();
        result = await thunk(subLevel);
      } catch (error) {
        const closeError = await closeDatabase(subLevel, level).then(() => void 0, (failure) => failure);
        if (closeError !== void 0) {
          throw new PrivateStateStorageError(`Operation on private state database "${ctx.dbName}" failed, and the database handle could not be closed afterwards. The database stays locked for the rest of this process.`, { cause: error, closeError });
        }
        throw error;
      }
      await closeDatabase(subLevel, level);
      return result;
    });
    METADATA_KEY = "__midnight_encryption_metadata__";
    DEFAULT_MAX_ROTATION_ENTRIES = 1e4;
    PROCESS_KEY = randomBytes(32);
    computePasswordFingerprint = (password, saltHex) => hmac(sha256, PROCESS_KEY, new TextEncoder().encode(`${password}:${saltHex}`));
    encryptionCache = /* @__PURE__ */ new Map();
    KEY_CHECK_PLAINTEXT = "midnight-private-state-key-check";
    readMetadata = async (subLevel) => {
      try {
        const metadataJson = await subLevel.get(METADATA_KEY);
        return metadataJson ? JSON.parse(metadataJson) : void 0;
      } catch (error) {
        if (error && typeof error === "object" && "code" in error && error.code === "LEVEL_NOT_FOUND") {
          return void 0;
        }
        throw error;
      }
    };
    findEncryptedRecord = async (subLevel) => {
      for await (const [key, value] of subLevel.iterator()) {
        if (key !== METADATA_KEY && StorageEncryption.isEncrypted(value)) {
          return value;
        }
      }
      return void 0;
    };
    resolveStoreSalt = async (subLevel, metadata) => {
      if (metadata?.keyCheck !== void 0) {
        return { salt: import_buffer3.Buffer.from(metadata.salt, "hex") };
      }
      const record = await findEncryptedRecord(subLevel);
      if (metadata !== void 0) {
        return { salt: import_buffer3.Buffer.from(metadata.salt, "hex"), unverifiedRecord: record };
      }
      return {
        salt: record === void 0 ? import_buffer3.Buffer.from(randomBytes(32)) : readEmbeddedSalt(record),
        unverifiedRecord: record
      };
    };
    isWrongKeyError = (error) => error instanceof PrivateStateDecryptionError && error.reason === "wrong-key";
    verifyKeyCheck = async (encryption, keyCheck) => {
      let plaintext;
      try {
        plaintext = await encryption.decrypt(keyCheck);
      } catch (error) {
        if (isWrongKeyError(error)) {
          throw new PrivateStateDecryptionError("The password does not match this store", "wrong-key", { cause: error });
        }
        throw error;
      }
      if (plaintext !== KEY_CHECK_PLAINTEXT) {
        throw new PrivateStateDecryptionError("The password does not match this store", "wrong-key");
      }
    };
    verifyPasswordOpensRecord = async (record, password, storeEncryption, cryptoBackend) => {
      const recordSalt = readEmbeddedSalt(record);
      const recordEncryption = recordSalt.equals(storeEncryption.getSalt()) ? storeEncryption : await StorageEncryption.create(password, { existingSalt: recordSalt, cryptoBackend });
      await recordEncryption.decryptWithPassword(record, password);
    };
    resolveEncryption = async (subLevel, cacheKey, passwordProvider, cryptoBackend) => {
      const password = await getPasswordFromProvider(passwordProvider);
      const metadata = await readMetadata(subLevel);
      const { salt, unverifiedRecord } = await resolveStoreSalt(subLevel, metadata);
      const saltHex = salt.toString("hex");
      const fingerprint = computePasswordFingerprint(password, saltHex);
      const cached = encryptionCache.get(cacheKey);
      const encryption = cached && cached.saltHex === saltHex && timingSafeEqual(fingerprint, cached.passwordFingerprint) ? cached.encryption : await StorageEncryption.create(password, { existingSalt: salt, cryptoBackend });
      if (metadata?.keyCheck !== void 0) {
        await verifyKeyCheck(encryption, metadata.keyCheck);
      } else {
        if (unverifiedRecord !== void 0) {
          await verifyPasswordOpensRecord(unverifiedRecord, password, encryption, cryptoBackend);
        }
        const upgraded = {
          ...metadata,
          salt: saltHex,
          version: metadata?.version ?? 1,
          keyCheck: await encryption.encrypt(KEY_CHECK_PLAINTEXT)
        };
        await subLevel.put(METADATA_KEY, JSON.stringify(upgraded));
      }
      encryptionCache.set(cacheKey, { encryption, saltHex, passwordFingerprint: fingerprint });
      return encryption;
    };
    invalidateEncryptionCacheForDb = (dbName, privateStateStoreName, signingKeyStoreName) => {
      const privateStateKey = `${dbName}:${privateStateStoreName}`;
      const signingKeyKey = `${dbName}:${signingKeyStoreName}`;
      encryptionCache.delete(privateStateKey);
      encryptionCache.delete(signingKeyKey);
    };
    rotateStorePassword = async (params) => {
      const { ctx, storeName, oldPasswordProvider, newPasswordProvider, maxEntries } = params;
      return withSubLevel(ctx, storeName, async (subLevel) => {
        const oldPassword = await getPasswordFromProvider(oldPasswordProvider);
        const newPassword = await getPasswordFromProvider(newPasswordProvider);
        const metadata = await readMetadata(subLevel);
        const { salt } = await resolveStoreSalt(subLevel, metadata);
        const oldEncryption = await StorageEncryption.create(oldPassword, { existingSalt: salt, cryptoBackend: ctx.cryptoBackend });
        const newEncryption = await StorageEncryption.create(newPassword, { cryptoBackend: ctx.cryptoBackend });
        const newSalt = newEncryption.getSalt();
        if (metadata?.keyCheck !== void 0) {
          try {
            await verifyKeyCheck(oldEncryption, metadata.keyCheck);
          } catch (error) {
            if (isWrongKeyError(error)) {
              throw new InvalidArgumentError("Old password is incorrect: failed to decrypt existing data", { cause: error });
            }
            throw error;
          }
        }
        const entriesToMigrate = [];
        let firstEntryValidated = false;
        for await (const [key, encryptedValue] of subLevel.iterator()) {
          if (key === METADATA_KEY)
            continue;
          if (entriesToMigrate.length >= maxEntries) {
            throw new PrivateStateLimitExceededError(`Entry count exceeds maximum allowed (${maxEntries}). Use the maxEntries option to increase the limit if needed.`);
          }
          if (!firstEntryValidated) {
            try {
              await decryptValue(encryptedValue, oldEncryption, oldPassword);
            } catch (error) {
              if (isWrongKeyError(error)) {
                throw new InvalidArgumentError("Old password is incorrect: failed to decrypt existing data", { cause: error });
              }
              throw error;
            }
            firstEntryValidated = true;
          }
          try {
            const decryptedValue = await decryptValue(encryptedValue, oldEncryption, oldPassword);
            entriesToMigrate.push({ key, decryptedValue });
          } catch (error) {
            const errorMessage = error instanceof Error ? error.message : "Unknown error";
            throw new PrivateStateDecryptionError(`Failed to decrypt entry "${key}": ${errorMessage}. Successfully processed ${entriesToMigrate.length} entries before failure.`, error instanceof PrivateStateDecryptionError ? error.reason : "malformed", { cause: error });
          }
        }
        const operations = [];
        for (const { key, decryptedValue } of entriesToMigrate) {
          try {
            const encryptedValue = await newEncryption.encrypt(decryptedValue);
            operations.push({ type: "put", key, value: encryptedValue });
          } catch (error) {
            const errorMessage = error instanceof Error ? error.message : "Unknown error";
            throw new PrivateStateStorageError(`Failed to re-encrypt entry "${key}": ${errorMessage}. Original data is still encrypted with old password.`, { cause: error });
          }
        }
        const newMetadata = {
          salt: newSalt.toString("hex"),
          version: 1,
          keyCheck: await newEncryption.encrypt(KEY_CHECK_PLAINTEXT)
        };
        operations.push({ type: "put", key: METADATA_KEY, value: JSON.stringify(newMetadata) });
        try {
          await subLevel.batch(operations);
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : "Unknown error";
          throw new PrivateStateStorageError(`Failed to write re-encrypted data: ${errorMessage}. Your data may be in an inconsistent state. Keep both old and new passwords until you can verify data integrity.`, { cause: error });
        }
        return { entriesMigrated: entriesToMigrate.length };
      });
    };
    subLevelMaybeGet = (ctx, levelName, key, passwordProvider) => withSubLevel(ctx, levelName, async (subLevel) => {
      const encryption = await resolveEncryption(subLevel, `${ctx.dbName}:${levelName}`, passwordProvider, ctx.cryptoBackend);
      try {
        const encryptedValue = await subLevel.get(key);
        if (encryptedValue === void 0) {
          return null;
        }
        let decryptedValue;
        if (StorageEncryption.isEncrypted(encryptedValue)) {
          const version = StorageEncryption.getVersion(encryptedValue);
          if (version === 1) {
            const password = await getPasswordFromProvider(passwordProvider);
            decryptedValue = await encryption.decryptWithPassword(encryptedValue, password);
            const reEncrypted = await encryption.encrypt(decryptedValue);
            await subLevel.put(key, reEncrypted);
          } else {
            decryptedValue = await encryption.decrypt(encryptedValue);
          }
        } else {
          decryptedValue = encryptedValue;
          const reEncrypted = await encryption.encrypt(encryptedValue);
          await subLevel.put(key, reEncrypted);
        }
        const value = parse(decryptedValue);
        if (value === void 0) {
          return null;
        }
        return value;
      } catch (error) {
        if (error && typeof error === "object" && "code" in error && error.code === "LEVEL_NOT_FOUND") {
          return null;
        }
        throw error;
      }
    });
    getAllEntries = (ctx, levelName, passwordProvider, keyPrefix = "") => withSubLevel(ctx, levelName, async (subLevel) => {
      const encryption = await resolveEncryption(subLevel, `${ctx.dbName}:${levelName}`, passwordProvider, ctx.cryptoBackend);
      const entries = /* @__PURE__ */ new Map();
      let password = null;
      for await (const [key, encryptedValue] of subLevel.iterator()) {
        if (key === METADATA_KEY || !key.startsWith(keyPrefix)) {
          continue;
        }
        let decryptedValue;
        let needsReEncryption = false;
        if (StorageEncryption.isEncrypted(encryptedValue)) {
          const version = StorageEncryption.getVersion(encryptedValue);
          if (version === 1) {
            if (password === null) {
              password = await getPasswordFromProvider(passwordProvider);
            }
            decryptedValue = await encryption.decryptWithPassword(encryptedValue, password);
            needsReEncryption = true;
          } else {
            decryptedValue = await encryption.decrypt(encryptedValue);
          }
        } else {
          decryptedValue = encryptedValue;
          needsReEncryption = true;
        }
        if (needsReEncryption) {
          const reEncrypted = await encryption.encrypt(decryptedValue);
          await subLevel.put(key, reEncrypted);
        }
        const value = parse(decryptedValue);
        entries.set(key, value);
      }
      return entries;
    });
    CURRENT_EXPORT_VERSION = 1;
    SUPPORTED_EXPORT_VERSIONS = [1];
    EXPECTED_SALT_LENGTH = 64;
    validateExportPassword = (password) => {
      try {
        validatePassword(password);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Invalid export password";
        throw new PrivateStateExportError(message, { cause: error });
      }
    };
    validateSigningKeyExportPassword = (password) => {
      try {
        validatePassword(password);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Invalid export password";
        throw new SigningKeyExportError(message, { cause: error });
      }
    };
    validateImportPassword = (password) => {
      try {
        validatePassword(password);
      } catch (error) {
        if (error instanceof PasswordValidationError) {
          throw new ImportPasswordValidationError(error);
        }
        throw error;
      }
    };
    validateSalt = (salt) => {
      if (salt.length !== EXPECTED_SALT_LENGTH) {
        throw new InvalidExportFormatError("Invalid salt length");
      }
      if (!/^[0-9a-fA-F]+$/.test(salt)) {
        throw new InvalidExportFormatError("Invalid salt format");
      }
    };
    validateSigningKeyAddress = (address) => {
      try {
        assertIsContractAddress(address);
      } catch (error) {
        if (!(error instanceof InvalidArgumentError)) {
          throw error;
        }
        throw new InvalidExportFormatError(`Invalid contract address in import: ${error.message}`);
      }
    };
    validateSigningKeyValue = (value) => {
      if (!isValidSigningKey(value)) {
        throw new InvalidExportFormatError("Invalid signing key value");
      }
    };
    BROWSER_WARNING_KEY = "__midnight_browser_warning_shown__";
    isBrowserEnvironment = () => {
      const global2 = globalThis;
      return typeof globalThis !== "undefined" && "window" in globalThis && global2.window !== void 0 && "document" in globalThis && global2.document !== void 0;
    };
    getSessionStorage = () => {
      if (typeof globalThis !== "undefined" && "sessionStorage" in globalThis) {
        return globalThis.sessionStorage;
      }
      return void 0;
    };
    showBrowserWarning = () => {
      if (!isBrowserEnvironment()) {
        return;
      }
      try {
        const storage = getSessionStorage();
        if (storage) {
          if (storage.getItem(BROWSER_WARNING_KEY)) {
            return;
          }
          storage.setItem(BROWSER_WARNING_KEY, "true");
        }
      } catch (error) {
        console.debug("MIDNIGHT: Could not access sessionStorage for warning deduplication:", error instanceof Error ? error.message : "Unknown error");
      }
      console.warn(`\u26A0\uFE0F MIDNIGHT: Private state and signing keys are stored in browser storage.
Clearing browser cache or storage will permanently destroy this data.
For assets with real-world value, this may result in irreversible financial loss.
Use exportPrivateStates() and exportSigningKeys() to create backups.`);
    };
    levelPrivateStateProvider = (config) => {
      const fullConfig = { ...DEFAULT_CONFIG, ...config };
      if (!config.privateStoragePasswordProvider) {
        throw new ConfigurationError("privateStoragePasswordProvider is required.\nProvide a function that returns a strong, secret password (minimum 16 characters).");
      }
      if (!config.accountId || config.accountId.trim().length === 0) {
        throw new ConfigurationError("accountId is required.\nProvide an account identifier (the wallet coin public key) to scope storage and prevent cross-account data access.");
      }
      const passwordProvider = config.privateStoragePasswordProvider;
      const ctx = {
        dbName: fullConfig.midnightDbName,
        createLevel: fullConfig.levelFactory ?? defaultLevelFactory,
        cryptoBackend: config.cryptoBackend
      };
      const scopedNames = {
        privateState: getScopedLevelName(fullConfig.privateStateStoreName, config.accountId),
        signingKey: getScopedLevelName(fullConfig.signingKeyStoreName, config.accountId)
      };
      showBrowserWarning();
      const verifyStorePassword = async (subLevel, levelName) => {
        await resolveEncryption(subLevel, `${ctx.dbName}:${levelName}`, passwordProvider, ctx.cryptoBackend);
      };
      const contractPrivateStates = (contractAddress) => {
        const prefix = `${contractAddress}:`;
        const view = {
          contractAddress,
          /** {@inheritDoc ContractPrivateStates.get} */
          async get(privateStateId) {
            const { privateState } = scopedNames;
            const scopedKey = `${prefix}${privateStateId}`;
            return subLevelMaybeGet(ctx, privateState, scopedKey, passwordProvider);
          },
          /** {@inheritDoc ContractPrivateStates.remove} */
          async remove(privateStateId) {
            const { privateState } = scopedNames;
            const scopedKey = `${prefix}${privateStateId}`;
            return withSubLevel(ctx, privateState, async (subLevel) => {
              await verifyStorePassword(subLevel, privateState);
              await subLevel.del(scopedKey);
            });
          },
          /** {@inheritDoc ContractPrivateStates.set} */
          async set(privateStateId, state) {
            assertSerializablePrivateState(state, String(privateStateId));
            const { privateState } = scopedNames;
            const scopedKey = `${prefix}${privateStateId}`;
            const serialized = stringify(state);
            return withSubLevel(ctx, privateState, async (subLevel) => {
              const encryption = await resolveEncryption(subLevel, `${ctx.dbName}:${privateState}`, passwordProvider, ctx.cryptoBackend);
              await subLevel.put(scopedKey, await encryption.encrypt(serialized));
            });
          },
          /** {@inheritDoc ContractPrivateStates.clear} */
          async clear() {
            const { privateState } = scopedNames;
            return withSubLevel(ctx, privateState, async (subLevel) => {
              await verifyStorePassword(subLevel, privateState);
              const keys = (await subLevel.keys().all()).filter((key) => key.startsWith(prefix));
              await subLevel.batch(keys.map((key) => ({ type: "del", key })));
            });
          },
          /** {@inheritDoc ContractPrivateStates.exportPrivateStates} */
          async exportPrivateStates(options) {
            const maxStates = options?.maxStates ?? MAX_EXPORT_STATES;
            if (options?.password !== void 0) {
              validateExportPassword(options.password);
            }
            const exportPassword = options?.password ?? await getPasswordFromProvider(passwordProvider);
            const { privateState } = scopedNames;
            const ownStates = await getAllEntries(ctx, privateState, passwordProvider, prefix);
            const states = new Map(Array.from(ownStates, ([scopedKey, value]) => [scopedKey.slice(prefix.length), value]));
            if (states.size === 0) {
              throw new PrivateStateExportError("No private states to export");
            }
            if (states.size > maxStates) {
              throw new PrivateStateExportError(`Too many states to export (${states.size}). Maximum allowed: ${maxStates}`);
            }
            const payload = {
              version: CURRENT_EXPORT_VERSION,
              exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
              stateCount: states.size,
              states: Object.fromEntries(Array.from(states.entries()).map(([key, value]) => [key, stringify(value)]))
            };
            const exportEncryption = await StorageEncryption.create(exportPassword, { cryptoBackend: ctx.cryptoBackend });
            const encryptedPayload = await exportEncryption.encrypt(JSON.stringify(payload));
            return {
              format: "midnight-private-state-export",
              encryptedPayload,
              salt: exportEncryption.getSalt().toString("hex")
            };
          },
          /** {@inheritDoc ContractPrivateStates.importPrivateStates} */
          async importPrivateStates(exportData, options) {
            const conflictStrategy = options?.conflictStrategy ?? "error";
            const maxStates = options?.maxStates ?? MAX_EXPORT_STATES;
            if (exportData.format !== "midnight-private-state-export") {
              throw new InvalidExportFormatError("Unrecognized export format");
            }
            if (!exportData.encryptedPayload || !exportData.salt) {
              throw new InvalidExportFormatError("Missing required fields");
            }
            validateSalt(exportData.salt);
            if (options?.password !== void 0) {
              validateImportPassword(options.password);
            }
            const importPassword = options?.password ?? await getPasswordFromProvider(passwordProvider);
            let payload;
            try {
              const salt = import_buffer3.Buffer.from(exportData.salt, "hex");
              const importEncryption = await StorageEncryption.create(importPassword, { existingSalt: salt, cryptoBackend: ctx.cryptoBackend });
              const decryptedJson = await importEncryption.decrypt(exportData.encryptedPayload);
              payload = JSON.parse(decryptedJson);
            } catch {
              throw new ExportDecryptionError();
            }
            if (!payload.states || typeof payload.states !== "object" || typeof payload.version !== "number" || typeof payload.stateCount !== "number") {
              throw new ExportDecryptionError();
            }
            if (!SUPPORTED_EXPORT_VERSIONS.includes(payload.version)) {
              throw new InvalidExportFormatError(`Export version ${payload.version} is not supported. Supported versions: ${SUPPORTED_EXPORT_VERSIONS.join(", ")}`);
            }
            const stateIds = Object.keys(payload.states);
            if (stateIds.length !== payload.stateCount) {
              throw new ExportDecryptionError();
            }
            if (stateIds.length > maxStates) {
              throw new InvalidExportFormatError(`Too many states in export (${stateIds.length}). Maximum allowed: ${maxStates}`);
            }
            if (conflictStrategy === "error") {
              let conflictCount = 0;
              for (const stateId of stateIds) {
                const existing = await view.get(stateId);
                if (existing !== null) {
                  conflictCount++;
                }
              }
              if (conflictCount > 0) {
                throw new ImportConflictError(conflictCount);
              }
            }
            let imported = 0;
            let skipped = 0;
            let overwritten = 0;
            for (const stateId of stateIds) {
              const serializedState = payload.states[stateId];
              const existingState = await view.get(stateId);
              if (existingState !== null) {
                if (conflictStrategy === "skip") {
                  skipped++;
                  continue;
                } else if (conflictStrategy === "overwrite") {
                  overwritten++;
                }
              }
              const state = parse(serializedState);
              await view.set(stateId, state);
              if (existingState === null) {
                imported++;
              }
            }
            return { imported, skipped, overwritten };
          }
        };
        return view;
      };
      const hasStoredSigningKey = (address) => withSubLevel(ctx, scopedNames.signingKey, async (subLevel) => {
        await verifyStorePassword(subLevel, scopedNames.signingKey);
        return await subLevel.get(storedAddress(address)) !== void 0;
      });
      const writeSigningKey = (address, signingKey) => {
        const { signingKey: signingKeyLevelName } = scopedNames;
        const serialized = stringify(signingKey);
        return withSubLevel(ctx, signingKeyLevelName, async (subLevel) => {
          const encryption = await resolveEncryption(subLevel, `${ctx.dbName}:${signingKeyLevelName}`, passwordProvider, ctx.cryptoBackend);
          await subLevel.put(storedAddress(address), await encryption.encrypt(serialized));
        });
      };
      return {
        /** {@inheritDoc PrivateStateProvider.forContract} */
        forContract(contractAddress) {
          assertIsContractAddress(contractAddress);
          return contractPrivateStates(storedAddress(contractAddress));
        },
        /** {@inheritDoc PrivateStateProvider.clearAll} */
        async clearAll() {
          const { privateState } = scopedNames;
          return withSubLevel(ctx, privateState, async (subLevel) => {
            await verifyStorePassword(subLevel, privateState);
            await subLevel.clear();
          });
        },
        /** {@inheritDoc PrivateStateProvider.getSigningKey} */
        async getSigningKey(address) {
          assertIsContractAddress(address);
          const { signingKey } = scopedNames;
          const stored = await subLevelMaybeGet(ctx, signingKey, storedAddress(address), passwordProvider);
          return stored === null ? null : readStoredSigningKey(stored, address);
        },
        /** {@inheritDoc PrivateStateProvider.removeSigningKey} */
        async removeSigningKey(address) {
          assertIsContractAddress(address);
          const { signingKey } = scopedNames;
          return withSubLevel(ctx, signingKey, async (subLevel) => {
            await verifyStorePassword(subLevel, signingKey);
            await subLevel.del(storedAddress(address));
          });
        },
        /** {@inheritDoc PrivateStateProvider.setSigningKey} */
        async setSigningKey(address, signingKey) {
          assertIsContractAddress(address);
          return writeSigningKey(address, signingKey);
        },
        /** {@inheritDoc PrivateStateProvider.clearSigningKeys} */
        async clearSigningKeys() {
          const { signingKey } = scopedNames;
          return withSubLevel(ctx, signingKey, async (subLevel) => {
            await verifyStorePassword(subLevel, signingKey);
            await subLevel.clear();
          });
        },
        /** {@inheritDoc PrivateStateProvider.exportSigningKeys} */
        async exportSigningKeys(options) {
          const maxKeys = options?.maxKeys ?? MAX_EXPORT_SIGNING_KEYS;
          if (options?.password !== void 0) {
            validateSigningKeyExportPassword(options.password);
          }
          const exportPassword = options?.password ?? await getPasswordFromProvider(passwordProvider);
          const { signingKey: scopedSigningKey } = scopedNames;
          const allKeys = await getAllEntries(ctx, scopedSigningKey, passwordProvider);
          if (allKeys.size === 0) {
            throw new SigningKeyExportError("No signing keys to export");
          }
          if (allKeys.size > maxKeys) {
            throw new SigningKeyExportError(`Too many keys to export (${allKeys.size}). Maximum allowed: ${maxKeys}`);
          }
          const payload = {
            version: CURRENT_EXPORT_VERSION,
            exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
            keyCount: allKeys.size,
            keys: Object.fromEntries(Array.from(allKeys, ([address, stored]) => [address, readStoredSigningKey(stored, address)]))
          };
          const exportEncryption = await StorageEncryption.create(exportPassword, { cryptoBackend: ctx.cryptoBackend });
          const encryptedPayload = await exportEncryption.encrypt(JSON.stringify(payload));
          return {
            format: "midnight-signing-key-export",
            encryptedPayload,
            salt: exportEncryption.getSalt().toString("hex")
          };
        },
        /** {@inheritDoc PrivateStateProvider.importSigningKeys} */
        async importSigningKeys(exportData, options) {
          const conflictStrategy = options?.conflictStrategy ?? "error";
          const maxKeys = options?.maxKeys ?? MAX_EXPORT_SIGNING_KEYS;
          if (exportData.format !== "midnight-signing-key-export") {
            throw new InvalidExportFormatError("Unrecognized export format");
          }
          if (!exportData.encryptedPayload || !exportData.salt) {
            throw new InvalidExportFormatError("Missing required fields");
          }
          validateSalt(exportData.salt);
          if (options?.password !== void 0) {
            validateImportPassword(options.password);
          }
          const importPassword = options?.password ?? await getPasswordFromProvider(passwordProvider);
          let payload;
          try {
            const salt = import_buffer3.Buffer.from(exportData.salt, "hex");
            const importEncryption = await StorageEncryption.create(importPassword, { existingSalt: salt, cryptoBackend: ctx.cryptoBackend });
            const decryptedJson = await importEncryption.decrypt(exportData.encryptedPayload);
            payload = JSON.parse(decryptedJson);
          } catch {
            throw new ExportDecryptionError();
          }
          if (!payload.keys || typeof payload.keys !== "object" || typeof payload.version !== "number" || typeof payload.keyCount !== "number") {
            throw new ExportDecryptionError();
          }
          if (!SUPPORTED_EXPORT_VERSIONS.includes(payload.version)) {
            throw new InvalidExportFormatError(`Export version ${payload.version} is not supported. Supported versions: ${SUPPORTED_EXPORT_VERSIONS.join(", ")}`);
          }
          const addresses = Object.keys(payload.keys);
          if (addresses.length !== payload.keyCount) {
            throw new ExportDecryptionError();
          }
          if (addresses.length > maxKeys) {
            throw new InvalidExportFormatError(`Too many keys in export (${addresses.length}). Maximum allowed: ${maxKeys}`);
          }
          for (const address of addresses) {
            validateSigningKeyAddress(address);
            validateSigningKeyValue(payload.keys[address]);
          }
          if (conflictStrategy === "error") {
            let conflictCount = 0;
            for (const address of addresses) {
              if (await hasStoredSigningKey(address)) {
                conflictCount++;
              }
            }
            if (conflictCount > 0) {
              throw new ImportConflictError(conflictCount, "signing key");
            }
          }
          let imported = 0;
          let skipped = 0;
          let overwritten = 0;
          for (const address of addresses) {
            const signingKey = payload.keys[address];
            const exists = await hasStoredSigningKey(address);
            if (exists) {
              if (conflictStrategy === "skip") {
                skipped++;
                continue;
              } else if (conflictStrategy === "overwrite") {
                overwritten++;
              }
            }
            await writeSigningKey(address, signingKey);
            if (!exists) {
              imported++;
            }
          }
          return { imported, skipped, overwritten };
        },
        async changePassword(oldPasswordProvider, newPasswordProvider, options) {
          const { privateState, signingKey } = scopedNames;
          const result = await rotateStorePassword({
            ctx,
            storeName: privateState,
            oldPasswordProvider,
            newPasswordProvider,
            maxEntries: options?.maxEntries ?? DEFAULT_MAX_ROTATION_ENTRIES
          });
          invalidateEncryptionCacheForDb(ctx.dbName, privateState, signingKey);
          return result;
        },
        async changeSigningKeysPassword(oldPasswordProvider, newPasswordProvider, options) {
          const { privateState, signingKey } = scopedNames;
          const result = await rotateStorePassword({
            ctx,
            storeName: signingKey,
            oldPasswordProvider,
            newPasswordProvider,
            maxEntries: options?.maxEntries ?? DEFAULT_MAX_ROTATION_ENTRIES
          });
          invalidateEncryptionCacheForDb(ctx.dbName, privateState, signingKey);
          return result;
        },
        /**
         * Clears the cached encryption key from process memory.
         *
         * @remarks
         * This method is only available on the object returned by
         * {@link levelPrivateStateProvider}; it is not part of the
         * {@link PrivateStateProvider} interface contract. Code that needs to
         * call it must hold a reference to the level-provider value rather than
         * to the interface.
         *
         * The provider caches the PBKDF2-derived AES key in memory after the first
         * read or write, because re-deriving it on every operation (600,000
         * iterations) would be prohibitively slow. Call this method when the
         * application reaches a logical security boundary — for example:
         *
         * - user logout
         * - session timeout
         * - app lock / screen lock
         * - before producing any in-process snapshot that could capture
         *   heap contents (e.g., a debug heap dump or core dump)
         *
         * This method does **not** protect on-disk backups of the LevelDB store:
         * the encrypted store is already on disk, the in-memory key is not part
         * of the backup, and clearing the cache before copying the database
         * files changes nothing about the resulting backup. To produce a
         * portable, separately-passworded backup, use
         * {@link ContractPrivateStates.exportPrivateStates} (one contract per export) instead.
         *
         * Subsequent operations will request the password from the configured
         * provider and re-derive the key on first access.
         *
         * **Limitations.** JavaScript does not guarantee immediate erasure of
         * memory due to immutable strings, non-deterministic garbage collection,
         * and V8 runtime internals (string interning, JIT artifacts, function
         * call stack copies). This method removes the application-level cache
         * reference, but residual copies of key material may remain in runtime
         * memory until reclaimed by GC. For threat models requiring cryptographic
         * memory hygiene at the OS level, use a hardware-backed key store outside
         * the JavaScript runtime.
         */
        async invalidateEncryptionCache() {
          const { privateState, signingKey } = scopedNames;
          invalidateEncryptionCacheForDb(ctx.dbName, privateState, signingKey);
        }
      };
    };
    migrateSublevel = (ctx, oldLevelName, newLevelName) => withDbLock(ctx.dbName, async () => {
      const level = await openDatabase(ctx);
      try {
        const oldSubLevel = level.sublevel(oldLevelName, {
          valueEncoding: "utf-8"
        });
        const newSubLevel = level.sublevel(newLevelName, {
          valueEncoding: "utf-8"
        });
        try {
          await oldSubLevel.open();
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : "Unknown error";
          throw new PrivateStateStorageError(`Failed to open source sublevel "${oldLevelName}": ${errorMessage}. Ensure no other process is accessing the database.`, { cause: error });
        }
        try {
          await newSubLevel.open();
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : "Unknown error";
          throw new PrivateStateStorageError(`Failed to open target sublevel "${newLevelName}": ${errorMessage}. Ensure no other process is accessing the database.`, { cause: error });
        }
        let count = 0;
        const operations = [];
        try {
          for await (const [key, value] of oldSubLevel.iterator()) {
            operations.push({ type: "put", key, value });
            count++;
          }
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : "Unknown error";
          throw new PrivateStateStorageError(`Failed to read data from source sublevel "${oldLevelName}" after ${count} entries: ${errorMessage}. Migration incomplete. Source data is unchanged.`, { cause: error });
        }
        if (operations.length > 0) {
          try {
            await newSubLevel.batch(operations);
          } catch (error) {
            const errorMessage = error instanceof Error ? error.message : "Unknown error";
            throw new PrivateStateStorageError(`Failed to write ${operations.length} entries to target sublevel "${newLevelName}": ${errorMessage}. Migration incomplete. Target sublevel may contain partial data. Source data at "${oldLevelName}" is unchanged.`, { cause: error });
          }
        }
        await newSubLevel.close();
        await oldSubLevel.close();
        return count;
      } finally {
        try {
          await level.close();
        } catch {
        }
      }
    });
    migrateToAccountScoped = async (config) => {
      const fullConfig = { ...DEFAULT_CONFIG, ...config };
      const ctx = {
        dbName: fullConfig.midnightDbName,
        createLevel: fullConfig.levelFactory ?? defaultLevelFactory
      };
      if (!config.accountId || config.accountId.trim().length === 0) {
        throw new ConfigurationError("accountId is required for migration");
      }
      const scopedPrivateStateLevelName = getScopedLevelName(fullConfig.privateStateStoreName, config.accountId);
      const scopedSigningKeyLevelName = getScopedLevelName(fullConfig.signingKeyStoreName, config.accountId);
      let privateStatesMigrated;
      try {
        privateStatesMigrated = await migrateSublevel(ctx, fullConfig.privateStateStoreName, scopedPrivateStateLevelName);
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : "Unknown error";
        throw new PrivateStateStorageError(`Migration failed during private states copy: ${errorMessage}. No data has been migrated. Source data is unchanged.`, { cause: error });
      }
      let signingKeysMigrated;
      try {
        signingKeysMigrated = await migrateSublevel(ctx, fullConfig.signingKeyStoreName, scopedSigningKeyLevelName);
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : "Unknown error";
        throw new PrivateStateStorageError(`Migration failed during signing keys copy: ${errorMessage}. WARNING: ${privateStatesMigrated} private states were already migrated to scoped location. Signing keys remain at original location. Manual intervention may be required.`, { cause: error });
      }
      return { privateStatesMigrated, signingKeysMigrated };
    };
  }
});

// ../node_modules/functional-red-black-tree/rbtree.js
var require_rbtree = __commonJS({
  "../node_modules/functional-red-black-tree/rbtree.js"(exports, module2) {
    "use strict";
    init_shim();
    module2.exports = createRBTree;
    var RED = 0;
    var BLACK = 1;
    function RBNode(color, key, value, left, right, count) {
      this._color = color;
      this.key = key;
      this.value = value;
      this.left = left;
      this.right = right;
      this._count = count;
    }
    function cloneNode(node) {
      return new RBNode(node._color, node.key, node.value, node.left, node.right, node._count);
    }
    function repaint(color, node) {
      return new RBNode(color, node.key, node.value, node.left, node.right, node._count);
    }
    function recount(node) {
      node._count = 1 + (node.left ? node.left._count : 0) + (node.right ? node.right._count : 0);
    }
    function RedBlackTree(compare, root) {
      this._compare = compare;
      this.root = root;
    }
    var proto = RedBlackTree.prototype;
    Object.defineProperty(proto, "keys", {
      get: function() {
        var result = [];
        this.forEach(function(k, v) {
          result.push(k);
        });
        return result;
      }
    });
    Object.defineProperty(proto, "values", {
      get: function() {
        var result = [];
        this.forEach(function(k, v) {
          result.push(v);
        });
        return result;
      }
    });
    Object.defineProperty(proto, "length", {
      get: function() {
        if (this.root) {
          return this.root._count;
        }
        return 0;
      }
    });
    proto.insert = function(key, value) {
      var cmp = this._compare;
      var n = this.root;
      var n_stack = [];
      var d_stack = [];
      while (n) {
        var d = cmp(key, n.key);
        n_stack.push(n);
        d_stack.push(d);
        if (d <= 0) {
          n = n.left;
        } else {
          n = n.right;
        }
      }
      n_stack.push(new RBNode(RED, key, value, null, null, 1));
      for (var s = n_stack.length - 2; s >= 0; --s) {
        var n = n_stack[s];
        if (d_stack[s] <= 0) {
          n_stack[s] = new RBNode(n._color, n.key, n.value, n_stack[s + 1], n.right, n._count + 1);
        } else {
          n_stack[s] = new RBNode(n._color, n.key, n.value, n.left, n_stack[s + 1], n._count + 1);
        }
      }
      for (var s = n_stack.length - 1; s > 1; --s) {
        var p = n_stack[s - 1];
        var n = n_stack[s];
        if (p._color === BLACK || n._color === BLACK) {
          break;
        }
        var pp = n_stack[s - 2];
        if (pp.left === p) {
          if (p.left === n) {
            var y = pp.right;
            if (y && y._color === RED) {
              p._color = BLACK;
              pp.right = repaint(BLACK, y);
              pp._color = RED;
              s -= 1;
            } else {
              pp._color = RED;
              pp.left = p.right;
              p._color = BLACK;
              p.right = pp;
              n_stack[s - 2] = p;
              n_stack[s - 1] = n;
              recount(pp);
              recount(p);
              if (s >= 3) {
                var ppp = n_stack[s - 3];
                if (ppp.left === pp) {
                  ppp.left = p;
                } else {
                  ppp.right = p;
                }
              }
              break;
            }
          } else {
            var y = pp.right;
            if (y && y._color === RED) {
              p._color = BLACK;
              pp.right = repaint(BLACK, y);
              pp._color = RED;
              s -= 1;
            } else {
              p.right = n.left;
              pp._color = RED;
              pp.left = n.right;
              n._color = BLACK;
              n.left = p;
              n.right = pp;
              n_stack[s - 2] = n;
              n_stack[s - 1] = p;
              recount(pp);
              recount(p);
              recount(n);
              if (s >= 3) {
                var ppp = n_stack[s - 3];
                if (ppp.left === pp) {
                  ppp.left = n;
                } else {
                  ppp.right = n;
                }
              }
              break;
            }
          }
        } else {
          if (p.right === n) {
            var y = pp.left;
            if (y && y._color === RED) {
              p._color = BLACK;
              pp.left = repaint(BLACK, y);
              pp._color = RED;
              s -= 1;
            } else {
              pp._color = RED;
              pp.right = p.left;
              p._color = BLACK;
              p.left = pp;
              n_stack[s - 2] = p;
              n_stack[s - 1] = n;
              recount(pp);
              recount(p);
              if (s >= 3) {
                var ppp = n_stack[s - 3];
                if (ppp.right === pp) {
                  ppp.right = p;
                } else {
                  ppp.left = p;
                }
              }
              break;
            }
          } else {
            var y = pp.left;
            if (y && y._color === RED) {
              p._color = BLACK;
              pp.left = repaint(BLACK, y);
              pp._color = RED;
              s -= 1;
            } else {
              p.left = n.right;
              pp._color = RED;
              pp.right = n.left;
              n._color = BLACK;
              n.right = p;
              n.left = pp;
              n_stack[s - 2] = n;
              n_stack[s - 1] = p;
              recount(pp);
              recount(p);
              recount(n);
              if (s >= 3) {
                var ppp = n_stack[s - 3];
                if (ppp.right === pp) {
                  ppp.right = n;
                } else {
                  ppp.left = n;
                }
              }
              break;
            }
          }
        }
      }
      n_stack[0]._color = BLACK;
      return new RedBlackTree(cmp, n_stack[0]);
    };
    function doVisitFull(visit, node) {
      if (node.left) {
        var v = doVisitFull(visit, node.left);
        if (v) {
          return v;
        }
      }
      var v = visit(node.key, node.value);
      if (v) {
        return v;
      }
      if (node.right) {
        return doVisitFull(visit, node.right);
      }
    }
    function doVisitHalf(lo, compare, visit, node) {
      var l = compare(lo, node.key);
      if (l <= 0) {
        if (node.left) {
          var v = doVisitHalf(lo, compare, visit, node.left);
          if (v) {
            return v;
          }
        }
        var v = visit(node.key, node.value);
        if (v) {
          return v;
        }
      }
      if (node.right) {
        return doVisitHalf(lo, compare, visit, node.right);
      }
    }
    function doVisit(lo, hi, compare, visit, node) {
      var l = compare(lo, node.key);
      var h = compare(hi, node.key);
      var v;
      if (l <= 0) {
        if (node.left) {
          v = doVisit(lo, hi, compare, visit, node.left);
          if (v) {
            return v;
          }
        }
        if (h > 0) {
          v = visit(node.key, node.value);
          if (v) {
            return v;
          }
        }
      }
      if (h > 0 && node.right) {
        return doVisit(lo, hi, compare, visit, node.right);
      }
    }
    proto.forEach = function rbTreeForEach(visit, lo, hi) {
      if (!this.root) {
        return;
      }
      switch (arguments.length) {
        case 1:
          return doVisitFull(visit, this.root);
          break;
        case 2:
          return doVisitHalf(lo, this._compare, visit, this.root);
          break;
        case 3:
          if (this._compare(lo, hi) >= 0) {
            return;
          }
          return doVisit(lo, hi, this._compare, visit, this.root);
          break;
      }
    };
    Object.defineProperty(proto, "begin", {
      get: function() {
        var stack = [];
        var n = this.root;
        while (n) {
          stack.push(n);
          n = n.left;
        }
        return new RedBlackTreeIterator(this, stack);
      }
    });
    Object.defineProperty(proto, "end", {
      get: function() {
        var stack = [];
        var n = this.root;
        while (n) {
          stack.push(n);
          n = n.right;
        }
        return new RedBlackTreeIterator(this, stack);
      }
    });
    proto.at = function(idx) {
      if (idx < 0) {
        return new RedBlackTreeIterator(this, []);
      }
      var n = this.root;
      var stack = [];
      while (true) {
        stack.push(n);
        if (n.left) {
          if (idx < n.left._count) {
            n = n.left;
            continue;
          }
          idx -= n.left._count;
        }
        if (!idx) {
          return new RedBlackTreeIterator(this, stack);
        }
        idx -= 1;
        if (n.right) {
          if (idx >= n.right._count) {
            break;
          }
          n = n.right;
        } else {
          break;
        }
      }
      return new RedBlackTreeIterator(this, []);
    };
    proto.ge = function(key) {
      var cmp = this._compare;
      var n = this.root;
      var stack = [];
      var last_ptr = 0;
      while (n) {
        var d = cmp(key, n.key);
        stack.push(n);
        if (d <= 0) {
          last_ptr = stack.length;
        }
        if (d <= 0) {
          n = n.left;
        } else {
          n = n.right;
        }
      }
      stack.length = last_ptr;
      return new RedBlackTreeIterator(this, stack);
    };
    proto.gt = function(key) {
      var cmp = this._compare;
      var n = this.root;
      var stack = [];
      var last_ptr = 0;
      while (n) {
        var d = cmp(key, n.key);
        stack.push(n);
        if (d < 0) {
          last_ptr = stack.length;
        }
        if (d < 0) {
          n = n.left;
        } else {
          n = n.right;
        }
      }
      stack.length = last_ptr;
      return new RedBlackTreeIterator(this, stack);
    };
    proto.lt = function(key) {
      var cmp = this._compare;
      var n = this.root;
      var stack = [];
      var last_ptr = 0;
      while (n) {
        var d = cmp(key, n.key);
        stack.push(n);
        if (d > 0) {
          last_ptr = stack.length;
        }
        if (d <= 0) {
          n = n.left;
        } else {
          n = n.right;
        }
      }
      stack.length = last_ptr;
      return new RedBlackTreeIterator(this, stack);
    };
    proto.le = function(key) {
      var cmp = this._compare;
      var n = this.root;
      var stack = [];
      var last_ptr = 0;
      while (n) {
        var d = cmp(key, n.key);
        stack.push(n);
        if (d >= 0) {
          last_ptr = stack.length;
        }
        if (d < 0) {
          n = n.left;
        } else {
          n = n.right;
        }
      }
      stack.length = last_ptr;
      return new RedBlackTreeIterator(this, stack);
    };
    proto.find = function(key) {
      var cmp = this._compare;
      var n = this.root;
      var stack = [];
      while (n) {
        var d = cmp(key, n.key);
        stack.push(n);
        if (d === 0) {
          return new RedBlackTreeIterator(this, stack);
        }
        if (d <= 0) {
          n = n.left;
        } else {
          n = n.right;
        }
      }
      return new RedBlackTreeIterator(this, []);
    };
    proto.remove = function(key) {
      var iter = this.find(key);
      if (iter) {
        return iter.remove();
      }
      return this;
    };
    proto.get = function(key) {
      var cmp = this._compare;
      var n = this.root;
      while (n) {
        var d = cmp(key, n.key);
        if (d === 0) {
          return n.value;
        }
        if (d <= 0) {
          n = n.left;
        } else {
          n = n.right;
        }
      }
      return;
    };
    function RedBlackTreeIterator(tree, stack) {
      this.tree = tree;
      this._stack = stack;
    }
    var iproto = RedBlackTreeIterator.prototype;
    Object.defineProperty(iproto, "valid", {
      get: function() {
        return this._stack.length > 0;
      }
    });
    Object.defineProperty(iproto, "node", {
      get: function() {
        if (this._stack.length > 0) {
          return this._stack[this._stack.length - 1];
        }
        return null;
      },
      enumerable: true
    });
    iproto.clone = function() {
      return new RedBlackTreeIterator(this.tree, this._stack.slice());
    };
    function swapNode(n, v) {
      n.key = v.key;
      n.value = v.value;
      n.left = v.left;
      n.right = v.right;
      n._color = v._color;
      n._count = v._count;
    }
    function fixDoubleBlack(stack) {
      var n, p, s, z;
      for (var i = stack.length - 1; i >= 0; --i) {
        n = stack[i];
        if (i === 0) {
          n._color = BLACK;
          return;
        }
        p = stack[i - 1];
        if (p.left === n) {
          s = p.right;
          if (s.right && s.right._color === RED) {
            s = p.right = cloneNode(s);
            z = s.right = cloneNode(s.right);
            p.right = s.left;
            s.left = p;
            s.right = z;
            s._color = p._color;
            n._color = BLACK;
            p._color = BLACK;
            z._color = BLACK;
            recount(p);
            recount(s);
            if (i > 1) {
              var pp = stack[i - 2];
              if (pp.left === p) {
                pp.left = s;
              } else {
                pp.right = s;
              }
            }
            stack[i - 1] = s;
            return;
          } else if (s.left && s.left._color === RED) {
            s = p.right = cloneNode(s);
            z = s.left = cloneNode(s.left);
            p.right = z.left;
            s.left = z.right;
            z.left = p;
            z.right = s;
            z._color = p._color;
            p._color = BLACK;
            s._color = BLACK;
            n._color = BLACK;
            recount(p);
            recount(s);
            recount(z);
            if (i > 1) {
              var pp = stack[i - 2];
              if (pp.left === p) {
                pp.left = z;
              } else {
                pp.right = z;
              }
            }
            stack[i - 1] = z;
            return;
          }
          if (s._color === BLACK) {
            if (p._color === RED) {
              p._color = BLACK;
              p.right = repaint(RED, s);
              return;
            } else {
              p.right = repaint(RED, s);
              continue;
            }
          } else {
            s = cloneNode(s);
            p.right = s.left;
            s.left = p;
            s._color = p._color;
            p._color = RED;
            recount(p);
            recount(s);
            if (i > 1) {
              var pp = stack[i - 2];
              if (pp.left === p) {
                pp.left = s;
              } else {
                pp.right = s;
              }
            }
            stack[i - 1] = s;
            stack[i] = p;
            if (i + 1 < stack.length) {
              stack[i + 1] = n;
            } else {
              stack.push(n);
            }
            i = i + 2;
          }
        } else {
          s = p.left;
          if (s.left && s.left._color === RED) {
            s = p.left = cloneNode(s);
            z = s.left = cloneNode(s.left);
            p.left = s.right;
            s.right = p;
            s.left = z;
            s._color = p._color;
            n._color = BLACK;
            p._color = BLACK;
            z._color = BLACK;
            recount(p);
            recount(s);
            if (i > 1) {
              var pp = stack[i - 2];
              if (pp.right === p) {
                pp.right = s;
              } else {
                pp.left = s;
              }
            }
            stack[i - 1] = s;
            return;
          } else if (s.right && s.right._color === RED) {
            s = p.left = cloneNode(s);
            z = s.right = cloneNode(s.right);
            p.left = z.right;
            s.right = z.left;
            z.right = p;
            z.left = s;
            z._color = p._color;
            p._color = BLACK;
            s._color = BLACK;
            n._color = BLACK;
            recount(p);
            recount(s);
            recount(z);
            if (i > 1) {
              var pp = stack[i - 2];
              if (pp.right === p) {
                pp.right = z;
              } else {
                pp.left = z;
              }
            }
            stack[i - 1] = z;
            return;
          }
          if (s._color === BLACK) {
            if (p._color === RED) {
              p._color = BLACK;
              p.left = repaint(RED, s);
              return;
            } else {
              p.left = repaint(RED, s);
              continue;
            }
          } else {
            s = cloneNode(s);
            p.left = s.right;
            s.right = p;
            s._color = p._color;
            p._color = RED;
            recount(p);
            recount(s);
            if (i > 1) {
              var pp = stack[i - 2];
              if (pp.right === p) {
                pp.right = s;
              } else {
                pp.left = s;
              }
            }
            stack[i - 1] = s;
            stack[i] = p;
            if (i + 1 < stack.length) {
              stack[i + 1] = n;
            } else {
              stack.push(n);
            }
            i = i + 2;
          }
        }
      }
    }
    iproto.remove = function() {
      var stack = this._stack;
      if (stack.length === 0) {
        return this.tree;
      }
      var cstack = new Array(stack.length);
      var n = stack[stack.length - 1];
      cstack[cstack.length - 1] = new RBNode(n._color, n.key, n.value, n.left, n.right, n._count);
      for (var i = stack.length - 2; i >= 0; --i) {
        var n = stack[i];
        if (n.left === stack[i + 1]) {
          cstack[i] = new RBNode(n._color, n.key, n.value, cstack[i + 1], n.right, n._count);
        } else {
          cstack[i] = new RBNode(n._color, n.key, n.value, n.left, cstack[i + 1], n._count);
        }
      }
      n = cstack[cstack.length - 1];
      if (n.left && n.right) {
        var split = cstack.length;
        n = n.left;
        while (n.right) {
          cstack.push(n);
          n = n.right;
        }
        var v = cstack[split - 1];
        cstack.push(new RBNode(n._color, v.key, v.value, n.left, n.right, n._count));
        cstack[split - 1].key = n.key;
        cstack[split - 1].value = n.value;
        for (var i = cstack.length - 2; i >= split; --i) {
          n = cstack[i];
          cstack[i] = new RBNode(n._color, n.key, n.value, n.left, cstack[i + 1], n._count);
        }
        cstack[split - 1].left = cstack[split];
      }
      n = cstack[cstack.length - 1];
      if (n._color === RED) {
        var p = cstack[cstack.length - 2];
        if (p.left === n) {
          p.left = null;
        } else if (p.right === n) {
          p.right = null;
        }
        cstack.pop();
        for (var i = 0; i < cstack.length; ++i) {
          cstack[i]._count--;
        }
        return new RedBlackTree(this.tree._compare, cstack[0]);
      } else {
        if (n.left || n.right) {
          if (n.left) {
            swapNode(n, n.left);
          } else if (n.right) {
            swapNode(n, n.right);
          }
          n._color = BLACK;
          for (var i = 0; i < cstack.length - 1; ++i) {
            cstack[i]._count--;
          }
          return new RedBlackTree(this.tree._compare, cstack[0]);
        } else if (cstack.length === 1) {
          return new RedBlackTree(this.tree._compare, null);
        } else {
          for (var i = 0; i < cstack.length; ++i) {
            cstack[i]._count--;
          }
          var parent = cstack[cstack.length - 2];
          fixDoubleBlack(cstack);
          if (parent.left === n) {
            parent.left = null;
          } else {
            parent.right = null;
          }
        }
      }
      return new RedBlackTree(this.tree._compare, cstack[0]);
    };
    Object.defineProperty(iproto, "key", {
      get: function() {
        if (this._stack.length > 0) {
          return this._stack[this._stack.length - 1].key;
        }
        return;
      },
      enumerable: true
    });
    Object.defineProperty(iproto, "value", {
      get: function() {
        if (this._stack.length > 0) {
          return this._stack[this._stack.length - 1].value;
        }
        return;
      },
      enumerable: true
    });
    Object.defineProperty(iproto, "index", {
      get: function() {
        var idx = 0;
        var stack = this._stack;
        if (stack.length === 0) {
          var r = this.tree.root;
          if (r) {
            return r._count;
          }
          return 0;
        } else if (stack[stack.length - 1].left) {
          idx = stack[stack.length - 1].left._count;
        }
        for (var s = stack.length - 2; s >= 0; --s) {
          if (stack[s + 1] === stack[s].right) {
            ++idx;
            if (stack[s].left) {
              idx += stack[s].left._count;
            }
          }
        }
        return idx;
      },
      enumerable: true
    });
    iproto.next = function() {
      var stack = this._stack;
      if (stack.length === 0) {
        return;
      }
      var n = stack[stack.length - 1];
      if (n.right) {
        n = n.right;
        while (n) {
          stack.push(n);
          n = n.left;
        }
      } else {
        stack.pop();
        while (stack.length > 0 && stack[stack.length - 1].right === n) {
          n = stack[stack.length - 1];
          stack.pop();
        }
      }
    };
    Object.defineProperty(iproto, "hasNext", {
      get: function() {
        var stack = this._stack;
        if (stack.length === 0) {
          return false;
        }
        if (stack[stack.length - 1].right) {
          return true;
        }
        for (var s = stack.length - 1; s > 0; --s) {
          if (stack[s - 1].left === stack[s]) {
            return true;
          }
        }
        return false;
      }
    });
    iproto.update = function(value) {
      var stack = this._stack;
      if (stack.length === 0) {
        throw new Error("Can't update empty node!");
      }
      var cstack = new Array(stack.length);
      var n = stack[stack.length - 1];
      cstack[cstack.length - 1] = new RBNode(n._color, n.key, value, n.left, n.right, n._count);
      for (var i = stack.length - 2; i >= 0; --i) {
        n = stack[i];
        if (n.left === stack[i + 1]) {
          cstack[i] = new RBNode(n._color, n.key, n.value, cstack[i + 1], n.right, n._count);
        } else {
          cstack[i] = new RBNode(n._color, n.key, n.value, n.left, cstack[i + 1], n._count);
        }
      }
      return new RedBlackTree(this.tree._compare, cstack[0]);
    };
    iproto.prev = function() {
      var stack = this._stack;
      if (stack.length === 0) {
        return;
      }
      var n = stack[stack.length - 1];
      if (n.left) {
        n = n.left;
        while (n) {
          stack.push(n);
          n = n.right;
        }
      } else {
        stack.pop();
        while (stack.length > 0 && stack[stack.length - 1].left === n) {
          n = stack[stack.length - 1];
          stack.pop();
        }
      }
    };
    Object.defineProperty(iproto, "hasPrev", {
      get: function() {
        var stack = this._stack;
        if (stack.length === 0) {
          return false;
        }
        if (stack[stack.length - 1].left) {
          return true;
        }
        for (var s = stack.length - 1; s > 0; --s) {
          if (stack[s - 1].right === stack[s]) {
            return true;
          }
        }
        return false;
      }
    });
    function defaultCompare(a, b) {
      if (a < b) {
        return -1;
      }
      if (a > b) {
        return 1;
      }
      return 0;
    }
    function createRBTree(compare) {
      return new RedBlackTree(compare || defaultCompare, null);
    }
  }
});

// ../node_modules/memory-level/lib/compare.js
var require_compare = __commonJS({
  "../node_modules/memory-level/lib/compare.js"(exports, module2) {
    "use strict";
    init_shim();
    module2.exports = function compare(a, b) {
      if (typeof a === "string") {
        return a < b ? -1 : a > b ? 1 : 0;
      }
      const length = Math.min(a.byteLength, b.byteLength);
      for (let i = 0; i < length; i++) {
        const cmp = a[i] - b[i];
        if (cmp !== 0) return cmp;
      }
      return a.byteLength - b.byteLength;
    };
  }
});

// ../node_modules/memory-level/lib/breathe.js
var require_breathe = __commonJS({
  "../node_modules/memory-level/lib/breathe.js"(exports, module2) {
    "use strict";
    init_shim();
    if (typeof process !== "undefined" && !process.browser && typeof globalThis !== "undefined" && typeof globalThis.setImmediate === "function") {
      const setImmediate = globalThis.setImmediate;
      module2.exports = function breathe() {
        return new Promise(setImmediate);
      };
    } else {
      module2.exports = async function breathe() {
      };
    }
  }
});

// ../node_modules/memory-level/lib/iterator.js
var require_iterator2 = __commonJS({
  "../node_modules/memory-level/lib/iterator.js"(exports) {
    "use strict";
    init_shim();
    var {
      AbstractIterator,
      AbstractKeyIterator,
      AbstractValueIterator
    } = require_abstract_level2();
    var compare = require_compare();
    var breathe = require_breathe();
    var kNone = /* @__PURE__ */ Symbol("none");
    var kIterator = /* @__PURE__ */ Symbol("iterator");
    var kLowerBound = /* @__PURE__ */ Symbol("lowerBound");
    var kUpperBound = /* @__PURE__ */ Symbol("upperBound");
    var kOutOfRange = /* @__PURE__ */ Symbol("outOfRange");
    var kReverse = /* @__PURE__ */ Symbol("reverse");
    var kOptions = /* @__PURE__ */ Symbol("options");
    var kTest = /* @__PURE__ */ Symbol("test");
    var kAdvance = /* @__PURE__ */ Symbol("advance");
    var kInit = /* @__PURE__ */ Symbol("init");
    function gt(value) {
      return compare(value, this[kUpperBound]) > 0;
    }
    function gte(value) {
      return compare(value, this[kUpperBound]) >= 0;
    }
    function lt(value) {
      return compare(value, this[kUpperBound]) < 0;
    }
    function lte(value) {
      return compare(value, this[kUpperBound]) <= 0;
    }
    var MemoryEntryIterator = class extends AbstractIterator {
      constructor(db, tree, options) {
        super(db, options);
        this[kInit](tree, options);
      }
      async _next() {
        if (!this[kIterator].valid) return void 0;
        const key = this[kIterator].key;
        const value = this[kIterator].value;
        if (!this[kTest](key)) return void 0;
        this[kIterator][this[kAdvance]]();
        return [key, value];
      }
      async _nextv(size, options) {
        const it = this[kIterator];
        const entries = [];
        while (it.valid && entries.length < size && this[kTest](it.key)) {
          entries.push([it.key, it.value]);
          it[this[kAdvance]]();
        }
        return entries;
      }
      async _all(options) {
        const size = this.limit - this.count;
        const it = this[kIterator];
        const entries = [];
        while (it.valid && entries.length < size && this[kTest](it.key)) {
          entries.push([it.key, it.value]);
          it[this[kAdvance]]();
        }
        return entries;
      }
    };
    var MemoryKeyIterator = class extends AbstractKeyIterator {
      constructor(db, tree, options) {
        super(db, options);
        this[kInit](tree, options);
      }
      async _next() {
        if (!this[kIterator].valid) return void 0;
        const key = this[kIterator].key;
        if (!this[kTest](key)) return void 0;
        this[kIterator][this[kAdvance]]();
        return key;
      }
      async _nextv(size, options) {
        const it = this[kIterator];
        const keys = [];
        while (it.valid && keys.length < size && this[kTest](it.key)) {
          keys.push(it.key);
          it[this[kAdvance]]();
        }
        return keys;
      }
      async _all(options) {
        const size = this.limit - this.count;
        const it = this[kIterator];
        const keys = [];
        while (it.valid && keys.length < size && this[kTest](it.key)) {
          keys.push(it.key);
          it[this[kAdvance]]();
        }
        return keys;
      }
    };
    var MemoryValueIterator = class extends AbstractValueIterator {
      constructor(db, tree, options) {
        super(db, options);
        this[kInit](tree, options);
      }
      async _next(options) {
        if (!this[kIterator].valid) return void 0;
        const key = this[kIterator].key;
        const value = this[kIterator].value;
        if (!this[kTest](key)) return void 0;
        this[kIterator][this[kAdvance]]();
        return value;
      }
      async _nextv(size, options) {
        const it = this[kIterator];
        const values = [];
        while (it.valid && values.length < size && this[kTest](it.key)) {
          values.push(it.value);
          it[this[kAdvance]]();
        }
        return values;
      }
      async _all(options) {
        const size = this.limit - this.count;
        const it = this[kIterator];
        const values = [];
        while (it.valid && values.length < size && this[kTest](it.key)) {
          values.push(it.value);
          it[this[kAdvance]]();
        }
        return values;
      }
    };
    var MemoryClearIterator = class extends AbstractKeyIterator {
      constructor(db, tree, options) {
        super(db, options);
        this[kInit](tree, options);
      }
      // This is not an abstract-level API
      async visit(visitor) {
        const limit = this.limit;
        const it = this[kIterator];
        let count = 0;
        while (true) {
          for (let i = 0; i < 500; i++) {
            if (++count > limit) return;
            if (!it.valid || !this[kTest](it.key)) return;
            visitor(it.key);
            it[this[kAdvance]]();
          }
          await breathe();
        }
      }
    };
    for (const Ctor of [MemoryEntryIterator, MemoryKeyIterator, MemoryValueIterator, MemoryClearIterator]) {
      Ctor.prototype[kInit] = function(tree, options) {
        this[kReverse] = options.reverse;
        this[kOptions] = options;
        if (!this[kReverse]) {
          this[kAdvance] = "next";
          this[kLowerBound] = "gte" in options ? options.gte : "gt" in options ? options.gt : kNone;
          this[kUpperBound] = "lte" in options ? options.lte : "lt" in options ? options.lt : kNone;
          if (this[kLowerBound] === kNone) {
            this[kIterator] = tree.begin;
          } else if ("gte" in options) {
            this[kIterator] = tree.ge(this[kLowerBound]);
          } else {
            this[kIterator] = tree.gt(this[kLowerBound]);
          }
          if (this[kUpperBound] !== kNone) {
            this[kTest] = "lte" in options ? lte : lt;
          }
        } else {
          this[kAdvance] = "prev";
          this[kLowerBound] = "lte" in options ? options.lte : "lt" in options ? options.lt : kNone;
          this[kUpperBound] = "gte" in options ? options.gte : "gt" in options ? options.gt : kNone;
          if (this[kLowerBound] === kNone) {
            this[kIterator] = tree.end;
          } else if ("lte" in options) {
            this[kIterator] = tree.le(this[kLowerBound]);
          } else {
            this[kIterator] = tree.lt(this[kLowerBound]);
          }
          if (this[kUpperBound] !== kNone) {
            this[kTest] = "gte" in options ? gte : gt;
          }
        }
      };
      Ctor.prototype[kTest] = function() {
        return true;
      };
      Ctor.prototype[kOutOfRange] = function(target) {
        if (!this[kTest](target)) {
          return true;
        } else if (this[kLowerBound] === kNone) {
          return false;
        } else if (!this[kReverse]) {
          if ("gte" in this[kOptions]) {
            return compare(target, this[kLowerBound]) < 0;
          } else {
            return compare(target, this[kLowerBound]) <= 0;
          }
        } else {
          if ("lte" in this[kOptions]) {
            return compare(target, this[kLowerBound]) > 0;
          } else {
            return compare(target, this[kLowerBound]) >= 0;
          }
        }
      };
      Ctor.prototype._seek = function(target, options) {
        if (this[kOutOfRange](target)) {
          this[kIterator] = this[kIterator].tree.end;
          this[kIterator].next();
        } else if (this[kReverse]) {
          this[kIterator] = this[kIterator].tree.le(target);
        } else {
          this[kIterator] = this[kIterator].tree.ge(target);
        }
      };
    }
    exports.MemoryEntryIterator = MemoryEntryIterator;
    exports.MemoryKeyIterator = MemoryKeyIterator;
    exports.MemoryValueIterator = MemoryValueIterator;
    exports.MemoryClearIterator = MemoryClearIterator;
  }
});

// ../node_modules/memory-level/lib/is-range-option.js
var require_is_range_option = __commonJS({
  "../node_modules/memory-level/lib/is-range-option.js"(exports, module2) {
    "use strict";
    init_shim();
    var rangeOptions = /* @__PURE__ */ new Set(["gt", "gte", "lt", "lte"]);
    module2.exports = function isRangeOption(k) {
      return rangeOptions.has(k);
    };
  }
});

// ../node_modules/memory-level/index.js
var require_memory_level = __commonJS({
  "../node_modules/memory-level/index.js"(exports) {
    "use strict";
    init_shim();
    var { AbstractLevel, AbstractSnapshot } = require_abstract_level2();
    var ModuleError = require_module_error();
    var createRBT = require_rbtree();
    var { MemoryEntryIterator } = require_iterator2();
    var { MemoryKeyIterator, MemoryValueIterator } = require_iterator2();
    var { MemoryClearIterator } = require_iterator2();
    var compare = require_compare();
    var isRangeOption = require_is_range_option();
    var kTree = /* @__PURE__ */ Symbol("tree");
    var MemoryLevel = class extends AbstractLevel {
      #tree;
      constructor(location, options) {
        if (typeof location === "object" && location !== null) {
          options = location;
        }
        let { storeEncoding, ...forward } = options || {};
        storeEncoding = storeEncoding || "buffer";
        if (!["buffer", "view", "utf8"].includes(storeEncoding)) {
          throw new ModuleError("The storeEncoding option must be 'buffer', 'view' or 'utf8'", {
            code: "LEVEL_ENCODING_NOT_SUPPORTED"
          });
        }
        super({
          seek: true,
          explicitSnapshots: true,
          permanence: false,
          createIfMissing: false,
          errorIfExists: false,
          has: true,
          getSync: true,
          encodings: { [storeEncoding]: true },
          signals: {
            // Would have no value here because the operations are synchronous
            iterators: false
          }
        }, forward);
        this.#tree = createRBT(compare);
      }
      async _put(key, value, options) {
        const it = this.#tree.find(key);
        if (it.valid) {
          this.#tree = it.update(value);
        } else {
          this.#tree = this.#tree.insert(key, value);
        }
      }
      async _get(key, options) {
        const tree = options.snapshot?.[kTree] ?? this.#tree;
        return tree.get(key);
      }
      _getSync(key, options) {
        const tree = options.snapshot?.[kTree] ?? this.#tree;
        return tree.get(key);
      }
      async _getMany(keys, options) {
        const tree = options.snapshot?.[kTree] ?? this.#tree;
        return keys.map(get, tree);
      }
      async _has(key, options) {
        const tree = options.snapshot?.[kTree] ?? this.#tree;
        return tree.get(key) !== void 0;
      }
      async _hasMany(keys, options) {
        const tree = options.snapshot?.[kTree] ?? this.#tree;
        return keys.map(has, tree);
      }
      async _del(key, options) {
        this.#tree = this.#tree.remove(key);
      }
      async _batch(operations, options) {
        let tree = this.#tree;
        for (const op of operations) {
          const key = op.key;
          const it = tree.find(key);
          if (op.type === "put") {
            tree = it.valid ? it.update(op.value) : tree.insert(key, op.value);
          } else {
            tree = it.remove();
          }
        }
        this.#tree = tree;
      }
      async _clear(options) {
        if (options.limit === -1 && !Object.keys(options).some(isRangeOption) && options.snapshot == null) {
          this.#tree = createRBT(compare);
          return;
        }
        const tree = options.snapshot?.[kTree] ?? this.#tree;
        const iterator = new MemoryClearIterator(this, tree, options);
        try {
          await iterator.visit(this.#clearKey);
        } finally {
          await iterator.close();
        }
      }
      #clearKey = (key) => {
        this.#tree = this.#tree.remove(key);
      };
      _iterator(options) {
        const tree = options.snapshot?.[kTree] ?? this.#tree;
        return new MemoryEntryIterator(this, tree, options);
      }
      _keys(options) {
        const tree = options.snapshot?.[kTree] ?? this.#tree;
        return new MemoryKeyIterator(this, tree, options);
      }
      _values(options) {
        const tree = options.snapshot?.[kTree] ?? this.#tree;
        return new MemoryValueIterator(this, tree, options);
      }
      _snapshot(options) {
        return new MemorySnapshot(this.#tree, options);
      }
    };
    var MemorySnapshot = class extends AbstractSnapshot {
      constructor(tree, options) {
        super(options);
        this[kTree] = tree;
      }
    };
    exports.MemoryLevel = MemoryLevel;
    function get(key) {
      return this.get(key);
    }
    function has(key) {
      return this.get(key) !== void 0;
    }
  }
});

// app.ts
init_shim();
init_dist5();

// ../src/index.ts
init_shim();

// ../src/durable.ts
init_shim();

// ../src/journal.ts
init_shim();
var metaIdFor = (privateStateId) => `__dps_meta__:${privateStateId}`;
var emptyMeta = () => ({ v: 1, seq: 0, pending: null, last: null, parked: [] });
var Journal = class {
  view;
  privateStateId;
  constructor(view, privateStateId) {
    this.view = view;
    this.privateStateId = privateStateId;
  }
  async read() {
    const m = await this.view.get(metaIdFor(this.privateStateId));
    if (m == null) return emptyMeta();
    if (m.v !== 1) throw new Error(`unsupported journal version ${String(m.v)}`);
    return m;
  }
  write(m) {
    return this.view.set(metaIdFor(this.privateStateId), m);
  }
  getState() {
    return this.view.get(this.privateStateId);
  }
  setState(s) {
    return this.view.set(this.privateStateId, s);
  }
};

// ../src/locks.ts
init_shim();
var tails = /* @__PURE__ */ new Map();
var memoryLock = (key, fn) => {
  const prev = tails.get(key) ?? Promise.resolve();
  const run = prev.then(fn, fn);
  const tail = run.catch(() => void 0);
  tails.set(key, tail);
  void tail.then(() => {
    if (tails.get(key) === tail) tails.delete(key);
  });
  return run;
};
var webLocks = (key, fn) => {
  const locks = globalThis.navigator?.locks;
  if (!locks) throw new Error("Web Locks API not available; pass your own `lock`");
  return locks.request(`durable-private-state:${key}`, fn);
};

// ../src/types.ts
init_shim();
var InDoubtError = class extends Error {
  entry;
  constructor(entry, reason, cause) {
    super(`call ${entry.id} (${entry.circuitId}) is in doubt: ${reason}`, { cause });
    this.name = "InDoubtError";
    this.entry = entry;
  }
};
var StaleBundleError = class extends Error {
  localSeq;
  incomingSeq;
  constructor(localSeq, incomingSeq) {
    super(`refusing to import: local store is at seq ${localSeq}, bundle only at ${incomingSeq}`);
    this.name = "StaleBundleError";
    this.localSeq = localSeq;
    this.incomingSeq = incomingSeq;
  }
};

// ../src/bundle.ts
init_shim();
async function exportBundle(psp2, address, opts) {
  const states = await psp2.forContract(address).exportPrivateStates({ password: opts.password });
  let signingKeys;
  try {
    signingKeys = await psp2.exportSigningKeys({ password: opts.password });
  } catch {
    signingKeys = void 0;
  }
  return { format: "durable-private-state-bundle", v: 1, states, signingKeys };
}
async function defaultScratch() {
  const scratchPassword = `Scr@tch-${globalThis.crypto.randomUUID()}-Zq9!`;
  const { levelPrivateStateProvider: levelPrivateStateProvider2 } = await Promise.resolve().then(() => (init_dist5(), dist_exports));
  const { MemoryLevel } = await Promise.resolve().then(() => __toESM(require_memory_level(), 1));
  const dbs = /* @__PURE__ */ new Map();
  return levelPrivateStateProvider2({
    accountId: "scratch",
    privateStoragePasswordProvider: () => scratchPassword,
    levelFactory: (name) => {
      if (!dbs.has(name)) dbs.set(name, new MemoryLevel({ valueEncoding: "utf8" }));
      return dbs.get(name);
    }
  });
}
async function importBundle(psp2, address, privateStateId, b, opts) {
  if (b?.format !== "durable-private-state-bundle" || b.v !== 1) throw new Error("not a durable-private-state bundle");
  const mode = opts.mode ?? "newer-only";
  const local = (await psp2.forContract(address).get(metaIdFor(privateStateId)))?.seq ?? -1;
  if (mode === "newer-only" && local >= 0) {
    const scratch = await (opts.scratch ?? defaultScratch)();
    const sv = scratch.forContract(address);
    await sv.importPrivateStates(b.states, { password: opts.password });
    const incoming = (await sv.get(metaIdFor(privateStateId)))?.seq ?? 0;
    if (incoming < local) throw new StaleBundleError(local, incoming);
  }
  const states = await psp2.forContract(address).importPrivateStates(b.states, { password: opts.password, conflictStrategy: "overwrite" });
  const keys = b.signingKeys ? await psp2.importSigningKeys(b.signingKeys, { password: opts.password, conflictStrategy: "skip" }) : null;
  return { states, keys };
}

// ../src/durable.ts
var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
var SucceedEntirely = "SucceedEntirely";
var FailFallible = "FailFallible";
function createDurableCalls(o) {
  const engine2 = o.engine;
  const lock = o.lock ?? memoryLock;
  const now = o.now ?? Date.now;
  const lockKey = `${o.contractAddress.toLowerCase()}:${o.privateStateId}`;
  const view = () => o.providers.privateStateProvider.forContract(o.contractAddress);
  const journal = () => new Journal(view(), o.privateStateId);
  const policy = o.onFailFallible ?? "park";
  const isWatchTimeout = (e) => e?.code === "MIDNIGHT_JS_PR_WATCH_TIMED_OUT";
  let current = null;
  const baseView = (addr) => {
    const v = o.providers.privateStateProvider.forContract(addr);
    const w = Object.create(v);
    w.get = async (id) => {
      const got = await v.get(id);
      if (got != null || id !== o.privateStateId || !o.regenerate) return got;
      const fresh = await o.regenerate();
      await v.set(id, fresh);
      return fresh;
    };
    return w;
  };
  const psp2 = Object.create(o.providers.privateStateProvider);
  psp2.forContract = baseView;
  const mp = o.providers.midnightProvider;
  const midnightProvider = {
    supportedEras: mp.supportedEras,
    submitTx: async (tx) => {
      const txIds = o.txIdentifiers(tx.serialize());
      await patch(current, (e) => ({ ...e, phase: "submitting", txIds }));
      return mp.submitTx(tx);
    }
  };
  const wrapped = { ...o.providers, privateStateProvider: psp2, midnightProvider };
  async function patch(id, f) {
    const j = journal();
    const m = await j.read();
    if (!m.pending || m.pending.id !== id) throw new Error("journal entry vanished during call");
    await j.write({ ...m, pending: f(m.pending) });
  }
  async function finish2(m, e, outcome, apply) {
    const j = journal();
    if (apply) {
      await j.write({ ...m, pending: { ...e, phase: "landed" } });
      await j.setState(e.next);
    }
    const last = { id: e.id, circuitId: e.circuitId, outcome, txId: e.txId, at: now() };
    const parked = outcome === "failed-fallible" && policy === "park" ? [...m.parked, e].slice(-5) : m.parked;
    await j.write({ v: 1, seq: apply ? e.base + 1 : m.seq, pending: null, last, parked });
    return outcome;
  }
  function classify(m, e, record) {
    if (record.status === SucceedEntirely) return finish2(m, e, "committed", true);
    if (record.status === FailFallible) {
      return policy === "commit" ? finish2(m, e, "failed-fallible", true) : finish2(m, e, "failed-fallible", false);
    }
    return finish2(m, e, "failed-entirely", false);
  }
  async function resolvePending(m, waitMs) {
    const e = m.pending;
    if (e.phase === "landed") return finish2(m, e, "committed", true);
    if (e.phase === "prepared") return finish2(m, e, "discarded", false);
    const ids = e.txId ? [e.txId] : e.txIds;
    const probes = ids.map((id) => o.providers.publicDataProvider.watchForTxData(id, { maxWaitMs: waitMs }));
    try {
      const record = await Promise.any(probes);
      return await classify(m, e, record);
    } catch (err) {
      const errs = err instanceof AggregateError ? err.errors : [err];
      const onlyTimeouts = errs.every(isWatchTimeout);
      const dead = now() > e.preparedAt + e.ttlMs + (o.expiryMarginMs ?? 5 * 6e4);
      if (onlyTimeouts && dead) return finish2(m, e, "abandoned", false);
      return null;
    }
  }
  async function settle(waitMs) {
    const settled = [];
    const m = await journal().read();
    if (!m.pending) return { settled, inDoubt: null };
    const id = m.pending.id;
    const outcome = await resolvePending(m, waitMs).catch(() => null);
    if (outcome) {
      settled.push({ id, outcome });
      return { settled, inDoubt: null };
    }
    return { settled, inDoubt: (await journal().read()).pending };
  }
  const recoverWait = o.probeMs ?? 5e3;
  const recover = () => lock(lockKey, () => settle(recoverWait));
  async function call(circuitId, args) {
    return lock(lockKey, async () => {
      const first = await settle(recoverWait);
      if (first.inDoubt) throw new InDoubtError(first.inDoubt, "an earlier call has no known outcome yet; call recover() later");
      for (let attempt = 0; ; attempt++) {
        const retry = async (e) => {
          if (attempt >= (o.retries ?? 2)) throw e;
          await sleep((o.retryDelayMs ?? 500) * 2 ** attempt);
        };
        const m = await journal().read();
        const opts = engine2.createCallTxOptions(o.compiledContract, circuitId, o.contractAddress, o.privateStateId, void 0, args);
        let data;
        try {
          data = await engine2.createUnprovenCallTx(wrapped, opts);
        } catch (e) {
          await retry(e);
          continue;
        }
        const entry = {
          id: globalThis.crypto.randomUUID(),
          circuitId,
          phase: "prepared",
          base: m.seq,
          next: data.private.nextPrivateState,
          txIds: [],
          preparedAt: now(),
          ttlMs: o.providers.config.ttlSeconds * 1e3
        };
        await journal().write({ ...m, pending: entry });
        current = entry.id;
        let txId;
        try {
          txId = await engine2.submitTxAsync(wrapped, { unprovenTx: data.private.unprovenTx, circuitId });
        } catch (e) {
          const p = (await journal().read()).pending;
          if (p && p.phase === "prepared") {
            await finish2(await journal().read(), p, "discarded", false);
            await retry(e);
            continue;
          }
          throw new InDoubtError(p ?? entry, "submission was attempted but its result is unknown", e);
        }
        await patch(entry.id, (x) => ({ ...x, phase: "submitted", txId }));
        let record;
        try {
          record = await o.providers.publicDataProvider.watchForTxData(txId, { maxWaitMs: o.confirmTimeoutMs ?? 12e4 });
        } catch (e) {
          throw new InDoubtError({ ...entry, phase: "submitted", txId }, isWatchTimeout(e) ? "chain has not reported the tx yet" : "could not reach the indexer", e);
        }
        const outcome = await classify(await journal().read(), { ...entry, phase: "submitted", txId }, record);
        if (outcome !== "committed" && !(outcome === "failed-fallible" && policy === "commit")) {
          throw new engine2.TxFailedError("call", record, { circuitId, contractAddress: o.contractAddress, privateState: entry.next });
        }
        return { era: data.era, circuitId, private: data.private, public: { ...data.public, ...record }, calls: data.calls };
      }
    });
  }
  const callTx = new Proxy({}, {
    get: (_t, name) => typeof name === "string" ? (...args) => call(name, args) : void 0
  });
  return {
    call: (circuitId, ...args) => call(circuitId, args),
    /** Drop-in for `contract.callTx`: `durable.callTx.increment()` */
    callTx,
    recover,
    /** Apply a parked FailFallible entry after you checked the chain says its effects are on chain. */
    adoptParked: (id) => lock(lockKey, async () => {
      const j = journal();
      const m = await j.read();
      const e = m.parked.find((p) => p.id === id);
      if (!e || m.pending) throw new Error("nothing to adopt, or a call is pending");
      await j.setState(e.next);
      await j.write({ ...m, seq: m.seq + 1, parked: m.parked.filter((p) => p.id !== id) });
    }),
    /**
     * Manual verdict for a call stuck in doubt (e.g. you checked a block explorer / the node and know the tx was never sent).
     * 'commit' applies the journaled private state, 'discard' drops it. A wrong verdict forks private from public state.
     */
    forceResolve: (id, verdict) => lock(lockKey, async () => {
      const m = await journal().read();
      if (!m.pending || m.pending.id !== id) throw new Error("no such pending call");
      return finish2(m, m.pending, verdict === "commit" ? "committed" : "discarded", verdict === "commit");
    }),
    status: async () => {
      const m = await journal().read();
      return { seq: m.seq, pending: m.pending, parked: m.parked, last: m.last };
    },
    /** The current private state (regenerated if the store is empty and `regenerate` was given). */
    getState: async () => await baseView(o.contractAddress).get(o.privateStateId),
    exportBundle: (opts) => lock(lockKey, () => exportBundle(o.providers.privateStateProvider, o.contractAddress, opts)),
    importBundle: (b, opts) => lock(lockKey, async () => {
      const r = await importBundle(o.providers.privateStateProvider, o.contractAddress, o.privateStateId, b, opts);
      return r;
    }).then(async (r) => ({ ...r, recovered: await recover() }))
  };
}

// app.ts
var TxFailedError = class extends Error {
  constructor(_op, record, details) {
    super("tx failed");
    this.record = record;
    this.details = details;
  }
  record;
  details;
};
var ADDR = "cd".repeat(32);
var PSID = "counterPrivateState";
var chain = {
  landed: () => JSON.parse(localStorage.getItem("chain") ?? "{}"),
  land(id) {
    const l = chain.landed();
    l[id] = "SucceedEntirely";
    localStorage.setItem("chain", JSON.stringify(l));
  }
};
var hang = false;
var psp = levelPrivateStateProvider({ accountId: "browser-acct", privateStoragePasswordProvider: () => "Br0wser-Pass-Word-1!x" });
var engine = {
  TxFailedError,
  createCallTxOptions: (_c, circuitId) => ({ circuitId }),
  createUnprovenCallTx: async (p) => {
    const st = await p.privateStateProvider.forContract(ADDR).get(PSID) ?? { n: -1 };
    return { era: "v9", calls: [], public: {}, private: { nextPrivateState: { n: st.n + 1 }, unprovenTx: {} } };
  },
  submitTxAsync: (p) => p.midnightProvider.submitTx({ serialize: () => new TextEncoder().encode("tx-" + crypto.randomUUID()) })
};
var providers = {
  privateStateProvider: psp,
  config: { networkId: "undeployed", ttlSeconds: 600 },
  midnightProvider: { supportedEras: ["v9"], submitTx: async (tx) => {
    const id = new TextDecoder().decode(tx.serialize());
    chain.land(id);
    if (hang) await new Promise(() => {
    });
    return id;
  } },
  publicDataProvider: { watchForTxData: async (id) => {
    const s = chain.landed()[id];
    if (s) return { era: "v9", txId: id, status: s, identifiers: [id] };
    const e = new Error("timeout");
    e.code = "MIDNIGHT_JS_PR_WATCH_TIMED_OUT";
    throw e;
  } }
};
var durable = createDurableCalls({
  providers,
  compiledContract: {},
  contractAddress: ADDR,
  privateStateId: PSID,
  engine,
  lock: webLocks,
  txIdentifiers: (b) => [new TextDecoder().decode(b)],
  probeMs: 50,
  confirmTimeoutMs: 50
});
window.dps = {
  seed: async (n) => {
    const v = psp.forContract(ADDR);
    if (await v.get(PSID) == null) await v.set(PSID, { n });
  },
  state: () => durable.getState(),
  status: async () => {
    const s = await durable.status();
    return { seq: s.seq, pending: s.pending?.phase ?? null };
  },
  recover: async () => (await durable.recover()).settled.map((x) => x.outcome),
  call: async () => {
    hang = false;
    await durable.callTx.increment();
  },
  callThatNeverReturns: () => {
    hang = true;
    void durable.callTx.increment().catch(() => {
    });
  },
  // page is reloaded while this is pending
  chainTxCount: () => Object.keys(chain.landed()).length
};
document.title = "ready";
/*! Bundled license information:

ieee754/index.js:
ieee754/index.js:
  (*! ieee754. BSD-3-Clause License. Feross Aboukhadijeh <https://feross.org/opensource> *)

buffer/index.js:
buffer/index.js:
  (*!
   * The buffer module from node.js, for the browser.
   *
   * @author   Feross Aboukhadijeh <https://feross.org>
   * @license  MIT
   *)

@scure/base/index.js:
  (*! scure-base - MIT License (c) 2022 Paul Miller (paulmillr.com) *)

@noble/ciphers/utils.js:
  (*! noble-ciphers - MIT License (c) 2023 Paul Miller (paulmillr.com) *)
*/
