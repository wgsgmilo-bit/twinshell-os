/*
 * Pocket-8 — a small, dependency-free CHIP-8 interpreter.
 * Part of TwiShell. MIT licensed. See docs/THIRD_PARTY.md for the font credit.
 *
 * CHIP-8 is a 1970s fantasy console: 4 KB of RAM, sixteen 8-bit registers,
 * a 64x32 monochrome display and a sixteen-key hex keypad. Pocket-8 follows
 * the common "modern" quirks (VF reset on logic ops, VX shifted in place).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.Pocket8 = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var FONT = [
    0xF0, 0x90, 0x90, 0x90, 0xF0, // 0
    0x20, 0x60, 0x20, 0x20, 0x70, // 1
    0xF0, 0x10, 0xF0, 0x80, 0xF0, // 2
    0xF0, 0x10, 0xF0, 0x10, 0xF0, // 3
    0x90, 0x90, 0xF0, 0x10, 0x10, // 4
    0xF0, 0x80, 0xF0, 0x10, 0xF0, // 5
    0xF0, 0x80, 0xF0, 0x90, 0xF0, // 6
    0xF0, 0x10, 0x20, 0x40, 0x40, // 7
    0xF0, 0x90, 0xF0, 0x90, 0xF0, // 8
    0xF0, 0x90, 0xF0, 0x10, 0xF0, // 9
    0xF0, 0x90, 0xF0, 0x90, 0x90, // A
    0xE0, 0x90, 0xE0, 0x90, 0xE0, // B
    0xF0, 0x80, 0x80, 0x80, 0xF0, // C
    0xE0, 0x90, 0x90, 0x90, 0xE0, // D
    0xF0, 0x80, 0xF0, 0x80, 0xF0, // E
    0xF0, 0x80, 0xF0, 0x80, 0x80  // F
  ];
  var FONT_ADDR = 0x50;
  var CYCLES_PER_FRAME = 300;

  function Chip8() {
    this.memory = new Uint8Array(4096);
    this.display = new Uint8Array(64 * 32);
    this.V = new Uint8Array(16);
    this.stack = new Uint16Array(16);
    this.keys = new Uint8Array(16);
    this.reset();
  }

  Chip8.prototype.reset = function () {
    this.memory.fill(0);
    this.display.fill(0);
    this.V.fill(0);
    this.stack.fill(0);
    this.keys.fill(0);
    for (var i = 0; i < FONT.length; i++) this.memory[FONT_ADDR + i] = FONT[i];
    this.I = 0;
    this.pc = 0x200;
    this.sp = 0;
    this.dt = 0;
    this.st = 0;
    this.pendingKey = null;
    this.halted = false;
    this.cycles = 0;
  };

  Chip8.prototype.load = function (bytes) {
    this.reset();
    if (bytes.length > 3584) throw new Error('ROM is larger than CHIP-8 memory');
    for (var i = 0; i < bytes.length; i++) this.memory[0x200 + i] = bytes[i] & 0xFF;
    return this;
  };

  Chip8.prototype.setKey = function (index, down) {
    if (index < 0 || index > 15) return;
    this.keys[index] = down ? 1 : 0;
  };

  Chip8.prototype.clearKeys = function () {
    this.keys.fill(0);
  };

  // Decrement the delay and sound timers. Call once per 60 Hz display frame.
  Chip8.prototype.tickTimers = function () {
    if (this.dt > 0) this.dt--;
    if (this.st > 0) this.st--;
  };

  Chip8.prototype.cycle = function (budget) {
    var left = budget == null ? CYCLES_PER_FRAME : budget;
    while (left-- > 0 && !this.halted) this.step();
  };

  Chip8.prototype.step = function () {
    if (this.pendingKey) {
      for (var k = 0; k < 16; k++) {
        if (this.keys[k]) {
          this.V[this.pendingKey.reg] = k;
          this.pc = (this.pendingKey.pc + 2) & 0xFFF;
          this.pendingKey = null;
          break;
        }
      }
      return;
    }

    var pc = this.pc;
    var opcode = (this.memory[pc] << 8) | this.memory[pc + 1];
    this.pc = (pc + 2) & 0xFFF;
    this.cycles++;

    var x = (opcode & 0x0F00) >> 8;
    var y = (opcode & 0x00F0) >> 4;
    var n = opcode & 0x000F;
    var nn = opcode & 0x00FF;
    var nnn = opcode & 0x0FFF;
    var V = this.V;
    var t;

    switch (opcode & 0xF000) {
      case 0x0000:
        if (opcode === 0x00E0) {
          this.display.fill(0);
        } else if (opcode === 0x00EE) {
          if (this.sp > 0) {
            this.sp--;
            this.pc = this.stack[this.sp] & 0xFFF;
          } else {
            this.halted = true;
          }
        }
        break;

      case 0x1000:
        this.pc = nnn;
        break;

      case 0x2000:
        if (this.sp >= 16) {
          this.halted = true;
          break;
        }
        this.stack[this.sp++] = this.pc;
        this.pc = nnn;
        break;

      case 0x3000:
        if (V[x] === nn) this.pc = (this.pc + 2) & 0xFFF;
        break;

      case 0x4000:
        if (V[x] !== nn) this.pc = (this.pc + 2) & 0xFFF;
        break;

      case 0x5000:
        if (V[x] === V[y]) this.pc = (this.pc + 2) & 0xFFF;
        break;

      case 0x6000:
        V[x] = nn;
        break;

      case 0x7000:
        V[x] = (V[x] + nn) & 0xFF;
        break;

      case 0x8000:
        switch (n) {
          case 0x0: V[x] = V[y]; break;
          case 0x1: V[x] = V[x] | V[y]; V[0xF] = 0; break;
          case 0x2: V[x] = V[x] & V[y]; V[0xF] = 0; break;
          case 0x3: V[x] = V[x] ^ V[y]; V[0xF] = 0; break;
          case 0x4:
            t = V[x] + V[y];
            V[0xF] = t > 0xFF ? 1 : 0;
            V[x] = t & 0xFF;
            break;
          case 0x5:
            t = V[x] >= V[y] ? 1 : 0;
            V[x] = (V[x] - V[y]) & 0xFF;
            V[0xF] = t;
            break;
          case 0x6:
            t = V[x] & 1;
            V[x] = V[x] >> 1;
            V[0xF] = t;
            break;
          case 0x7:
            t = V[y] >= V[x] ? 1 : 0;
            V[x] = (V[y] - V[x]) & 0xFF;
            V[0xF] = t;
            break;
          case 0xE:
            t = (V[x] >> 7) & 1;
            V[x] = (V[x] << 1) & 0xFF;
            V[0xF] = t;
            break;
        }
        break;

      case 0x9000:
        if (V[x] !== V[y]) this.pc = (this.pc + 2) & 0xFFF;
        break;

      case 0xA000:
        this.I = nnn;
        break;

      case 0xB000:
        this.pc = (nnn + V[0]) & 0xFFF;
        break;

      case 0xC000:
        V[x] = ((Math.random() * 256) | 0) & nn;
        break;

      case 0xD000: {
        var vx = V[x] & 63;
        var vy = V[y] & 31;
        V[0xF] = 0;
        for (var row = 0; row < n; row++) {
          var bits = this.memory[(this.I + row) & 0xFFF];
          var py = (vy + row) & 31;
          for (var col = 0; col < 8; col++) {
            if (bits & (0x80 >> col)) {
              var px = (vx + col) & 63;
              var idx = py * 64 + px;
              if (this.display[idx]) V[0xF] = 1;
              this.display[idx] ^= 1;
            }
          }
        }
        break;
      }

      case 0xE000:
        if (n === 0xE) {
          if (this.keys[V[x] & 0xF]) this.pc = (this.pc + 2) & 0xFFF;
        } else if (n === 0x1) {
          if (!this.keys[V[x] & 0xF]) this.pc = (this.pc + 2) & 0xFFF;
        }
        break;

      case 0xF000:
        switch (nn) {
          case 0x07: V[x] = this.dt; break;
          case 0x0A:
            this.pendingKey = { reg: x, pc: pc };
            break;
          case 0x15: this.dt = V[x]; break;
          case 0x18: this.st = V[x]; break;
          case 0x1E: this.I = (this.I + V[x]) & 0xFFF; break;
          case 0x29: this.I = FONT_ADDR + ((V[x] & 0xF) * 5); break;
          case 0x33:
            this.memory[this.I & 0xFFF] = Math.floor(V[x] / 100) % 10;
            this.memory[(this.I + 1) & 0xFFF] = Math.floor(V[x] / 10) % 10;
            this.memory[(this.I + 2) & 0xFFF] = V[x] % 10;
            break;
          case 0x55:
            for (var i = 0; i <= x; i++) this.memory[(this.I + i) & 0xFFF] = V[i];
            break;
          case 0x65:
            for (var j = 0; j <= x; j++) V[j] = this.memory[(this.I + j) & 0xFFF];
            break;
        }
        break;
    }
  };

  // Render the 64x32 buffer to a canvas, using two colours.
  Chip8.prototype.render = function (canvas, colors) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    var w = canvas.width;
    var h = canvas.height;
    var sx = w / 64;
    var sy = h / 32;
    ctx.fillStyle = (colors && colors.bg) || '#17251c';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = (colors && colors.fg) || '#c9f06a';
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 64; x++) {
        if (this.display[y * 64 + x]) {
          ctx.fillRect(Math.floor(x * sx), Math.floor(y * sy), Math.ceil(sx), Math.ceil(sy));
        }
      }
    }
  };

  return {
    Chip8: Chip8,
    FONT: FONT,
    CYCLES_PER_FRAME: CYCLES_PER_FRAME,
    decodeRom: function (rom) {
      if (typeof atob === 'function') {
        var bin = atob(rom.base64);
        var out = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
        return out;
      }
      return Uint8Array.from(Buffer.from(rom.base64, 'base64'));
    }
  };
});
