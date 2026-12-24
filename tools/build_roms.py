#!/usr/bin/env python3
"""Tiny CHIP-8 assembler and the three original Pocket-8 ROMs for TwiShell.

Run from the repo root:  python3 tools/build_roms.py
It writes docs/pocket8-roms.js, which is loaded after docs/pocket8.js.
"""
import base64
import json
import pathlib
import struct

BANK = 0x300
FONT_ADDR = 0x50


class Asm:
    def __init__(self):
        self.buf = bytearray()
        self.labels = {}
        self.fixups = []

    # ---- layout -----------------------------------------------------------
    def label(self, name):
        assert name not in self.labels, "duplicate label " + name
        self.labels[name] = 0x200 + len(self.buf)

    def db(self, values):
        self.buf.extend(values)

    def _op(self, word):
        self.buf.extend(struct.pack(">H", word & 0xFFFF))

    def _fix(self, high, target):
        if isinstance(target, str):
            self.fixups.append((len(self.buf), target))
            addr = 0
        else:
            addr = target
        self._op(high | (addr & 0x0FFF))

    def finish(self):
        for offset, name in self.fixups:
            assert name in self.labels, "unknown label " + name
            addr = self.labels[name]
            if not (0x200 <= addr <= 0xFFF):
                raise ValueError("label out of ROM range: " + name)
            self.buf[offset] |= (addr >> 8) & 0x0F
            self.buf[offset + 1] = addr & 0xFF
        assert len(self.buf) <= 0xDFF, "ROM does not fit in 3584 bytes"
        return bytes(self.buf)

    # ---- instructions -----------------------------------------------------
    def cls(self): self._op(0x00E0)
    def ret(self): self._op(0x00EE)
    def jp(self, target): self._fix(0x1000, target)
    def call(self, target): self._fix(0x2000, target)
    def se_vx(self, x, nn): self._op(0x3000 | (x << 8) | (nn & 0xFF))
    def sne_vx(self, x, nn): self._op(0x4000 | (x << 8) | (nn & 0xFF))
    def se_vy(self, x, y): self._op(0x5000 | (x << 8) | (y << 4))
    def ld_vx(self, x, nn): self._op(0x6000 | (x << 8) | (nn & 0xFF))
    def add_vx(self, x, nn): self._op(0x7000 | (x << 8) | (nn & 0xFF))
    def ld_vy(self, x, y): self._op(0x8000 | (x << 8) | (y << 4) | 0x0)
    def or_vy(self, x, y): self._op(0x8000 | (x << 8) | (y << 4) | 0x1)
    def and_vy(self, x, y): self._op(0x8000 | (x << 8) | (y << 4) | 0x2)
    def xor_vy(self, x, y): self._op(0x8000 | (x << 8) | (y << 4) | 0x3)
    def add_vy(self, x, y): self._op(0x8000 | (x << 8) | (y << 4) | 0x4)
    def sub_vy(self, x, y): self._op(0x8000 | (x << 8) | (y << 4) | 0x5)
    def shr_vy(self, x, y): self._op(0x8000 | (x << 8) | (y << 4) | 0x6)
    def subn_vy(self, x, y): self._op(0x8000 | (x << 8) | (y << 4) | 0x7)
    def shl_vy(self, x, y): self._op(0x8000 | (x << 8) | (y << 4) | 0xE)
    def sne_vy(self, x, y): self._op(0x9000 | (x << 8) | (y << 4))
    def ld_i(self, target): self._fix(0xA000, target)
    def jp_v0(self, target): self._fix(0xB000, target)
    def rnd(self, x, nn): self._op(0xC000 | (x << 8) | (nn & 0xFF))
    def drw(self, x, y, n): self._op(0xD000 | (x << 8) | (y << 4) | (n & 0xF))
    def skp(self, x): self._op(0xE09E | (x << 8))
    def sknp(self, x): self._op(0xE0A1 | (x << 8))
    def ld_vdt(self, x): self._op(0xF007 | (x << 8))
    def ld_vkey(self, x): self._op(0xF00A | (x << 8))
    def ld_dt(self, x): self._op(0xF015 | (x << 8))
    def ld_st(self, x): self._op(0xF018 | (x << 8))
    def add_i(self, x): self._op(0xF01E | (x << 8))
    def ld_f(self, x): self._op(0xF029 | (x << 8))
    def bcd(self, x): self._op(0xF033 | (x << 8))
    def store_regs(self, x): self._op(0xF055 | (x << 8))
    def load_regs(self, x): self._op(0xF065 | (x << 8))

    # Bank helpers: memory 0x300+k mirrors Vk. load_bank(n) restores V0..Vn,
    # save_bank(n) writes V0..Vn back. VF is never part of the bank.
    def load_bank(self, high):
        self.ld_i(BANK)
        self.load_regs(high)

    def save_bank(self, high):
        self.ld_i(BANK)
        self.store_regs(high)


def sync_tail(a, loop_label, wait_label):
    """One 60 Hz frame: wait for the delay timer to expire, then loop."""
    a.ld_vx(0, 1)
    a.ld_dt(0)
    a.label(wait_label)
    a.ld_vdt(0)
    a.se_vx(0, 0)
    a.jp(wait_label)
    a.jp(loop_label)


# ===========================================================================
# Pocket Pong
# V3 paddle Y, V4 ball X, V5 ball Y, V8 dirX (1 = right), V9 dirY (1 = up),
# VA rallies, VB misses. V0-V2, VC-VE scratch.
# ===========================================================================
def build_pong():
    a = Asm()
    a.label("start")
    a.ld_vx(3, 14)
    a.ld_vx(4, 36)
    a.ld_vx(5, 15)
    a.ld_vx(8, 0)
    a.ld_vx(9, 0)
    a.ld_vx(0x0A, 0)
    a.ld_vx(0x0B, 0)
    a.save_bank(0x0E)

    a.label("main")
    a.load_bank(0x0E)

    # Pad up/down (keys 2 and 8).
    a.ld_vx(0, 8)
    a.sknp(0)
    a.jp("pad_down")
    a.ld_vx(0, 2)
    a.sknp(0)
    a.jp("pad_up")
    a.jp("after_pad")

    a.label("pad_down")
    a.ld_vx(0, 24)
    a.se_vy(3, 0)
    a.add_vx(3, 1)
    a.jp("after_pad")

    a.label("pad_up")
    a.ld_vx(0, 0)
    a.se_vy(3, 0)
    a.add_vx(3, 0xFF)

    a.label("after_pad")
    # A resets the ball.
    a.ld_vx(0, 5)
    a.sknp(0)
    a.call("reset_ball")

    # Horizontal movement.
    a.ld_vx(0, 0)
    a.se_vy(8, 0)
    a.jp("move_right")

    # Moving left.
    a.add_vx(4, 0xFF)
    a.ld_vx(0, 0)
    a.se_vy(4, 0)
    a.jp("left_check_paddle")
    a.add_vx(0x0B, 1)
    a.call("reset_ball")
    a.jp("after_x")

    a.label("left_check_paddle")
    a.ld_vx(0, 3)
    a.se_vy(4, 0)
    a.jp("after_x")
    # Overlap test 1: ballY + 1 >= paddleY
    a.ld_vy(0, 5)
    a.add_vx(0, 1)
    a.sub_vy(0, 3)
    a.se_vx(0x0F, 0)
    a.jp("check_low")
    a.jp("after_x")
    a.label("check_low")
    # Overlap test 2: paddleY + 7 >= ballY
    a.ld_vy(0, 3)
    a.add_vx(0, 7)
    a.sub_vy(0, 5)
    a.se_vx(0x0F, 0)
    a.jp("bounce")
    a.jp("after_x")
    a.label("bounce")
    a.add_vx(0x0A, 1)
    a.ld_vx(8, 1)
    a.ld_vx(4, 4)
    a.ld_vx(0, 3)
    a.ld_st(0)
    a.jp("after_x")

    a.label("move_right")
    a.add_vx(4, 1)
    a.ld_vx(0, 61)
    a.se_vy(4, 0)
    a.jp("after_x")
    a.ld_vx(8, 0)
    a.ld_vx(4, 60)

    a.label("after_x")
    # Vertical movement.
    a.ld_vx(0, 0)
    a.se_vy(9, 0)
    a.jp("move_up")
    a.add_vx(5, 1)
    a.ld_vx(0, 30)
    a.se_vy(5, 0)
    a.jp("after_y")
    a.ld_vx(9, 1)
    a.jp("after_y")

    a.label("move_up")
    a.add_vx(5, 0xFF)
    a.ld_vx(0, 0)
    a.se_vy(5, 0)
    a.jp("after_y")
    a.ld_vx(9, 0)

    a.label("after_y")
    a.cls()
    a.ld_i("paddle")
    a.ld_vx(1, 2)
    a.ld_vy(2, 3)
    a.drw(1, 2, 8)
    a.ld_i("ball")
    a.ld_vy(1, 4)
    a.ld_vy(2, 5)
    a.drw(1, 2, 2)
    # Rally count top-left, misses top-right.
    a.ld_f(0x0A)
    a.ld_vx(1, 2)
    a.ld_vx(2, 2)
    a.drw(1, 2, 5)
    a.ld_f(0x0B)
    a.ld_vx(1, 56)
    a.ld_vx(2, 2)
    a.drw(1, 2, 5)

    a.save_bank(0x0E)
    sync_tail(a, "main", "wait")

    a.label("reset_ball")
    a.ld_vx(4, 36)
    a.ld_vx(5, 15)
    a.ld_vx(8, 0)
    a.ld_vx(9, 0)
    a.ret()

    a.label("paddle")
    a.db([0xC0] * 8)
    a.label("ball")
    a.db([0xC0, 0xC0])
    return a.finish()


# ===========================================================================
# Starfall
# V3 basket X, V4 star X, V5 star Y, V7 catches, V8 misses. V0-V2, V6 scratch.
# ===========================================================================
def build_starfall():
    a = Asm()
    a.label("start")
    a.ld_vx(3, 28)
    a.ld_vx(4, 20)
    a.ld_vx(5, 2)
    a.ld_vx(7, 0)
    a.ld_vx(8, 0)
    a.save_bank(8)

    a.label("main")
    a.load_bank(8)
    a.ld_vx(0, 4)
    a.sknp(0)
    a.jp("go_left")
    a.ld_vx(0, 6)
    a.sknp(0)
    a.jp("go_right")
    a.jp("after_pad")

    a.label("go_left")
    a.ld_vx(0, 0)
    a.se_vy(3, 0)
    a.add_vx(3, 0xFF)
    a.jp("after_pad")

    a.label("go_right")
    a.ld_vx(0, 56)
    a.se_vy(3, 0)
    a.add_vx(3, 1)

    a.label("after_pad")
    a.add_vx(5, 1)
    a.ld_vx(0, 24)
    a.se_vy(5, 0)
    a.jp("draw")

    # Reach test: starX + 2 >= basketX
    a.ld_vy(0, 4)
    a.add_vx(0, 2)
    a.sub_vy(0, 3)
    a.se_vx(0x0F, 0)
    a.jp("check_right")
    a.jp("miss")
    a.label("check_right")
    # basketX + 7 >= starX
    a.ld_vy(0, 3)
    a.add_vx(0, 7)
    a.sub_vy(0, 4)
    a.se_vx(0x0F, 0)
    a.jp("caught")
    a.jp("miss")

    a.label("caught")
    a.add_vx(7, 1)
    a.ld_vx(0, 3)
    a.ld_st(0)
    a.call("new_star")
    a.jp("draw")

    a.label("miss")
    a.add_vx(8, 1)
    a.call("new_star")

    a.label("draw")
    a.cls()
    a.ld_i("basket")
    a.ld_vy(1, 3)
    a.ld_vx(2, 26)
    a.drw(1, 2, 3)
    a.ld_i("star")
    a.ld_vy(1, 4)
    a.ld_vy(2, 5)
    a.drw(1, 2, 3)
    a.ld_f(7)
    a.ld_vx(1, 2)
    a.ld_vx(2, 2)
    a.drw(1, 2, 5)
    a.ld_f(8)
    a.ld_vx(1, 56)
    a.ld_vx(2, 2)
    a.drw(1, 2, 5)

    a.save_bank(8)
    sync_tail(a, "main", "wait")

    a.label("new_star")
    a.rnd(4, 0x37)
    a.add_vx(4, 2)
    a.ld_vx(5, 2)
    a.ret()

    a.label("basket")
    a.db([0xFF, 0xDB, 0xAA])
    a.label("star")
    a.db([0x40, 0xE0, 0x40])
    return a.finish()


# ===========================================================================
# Byte Beat
# V3 marker X, V4 marker direction (0 right, 1 left), V5 zone X (12 wide),
# V6 hits, V7 misses, V8 previous A state. V0-V2, V9 scratch.
# ===========================================================================
def build_bytebeat():
    a = Asm()
    a.label("start")
    a.ld_vx(3, 4)
    a.ld_vx(4, 0)
    a.ld_vx(5, 12)
    a.ld_vx(6, 0)
    a.ld_vx(7, 0)
    a.ld_vx(8, 0)
    a.save_bank(8)

    a.label("main")
    a.load_bank(8)

    # Edge-detect A (key 5): V9 = 1 while held; trigger only on release -> press.
    a.ld_vx(0, 5)
    a.ld_vx(9, 0)
    a.sknp(0)
    a.ld_vx(9, 1)
    a.se_vy(9, 8)
    a.jp("changed")
    a.jp("after_trigger")

    a.label("changed")
    a.ld_vy(8, 9)
    a.ld_vx(0, 0)
    a.se_vy(9, 0)
    a.jp("check_trigger")

    a.label("after_trigger")
    a.ld_vx(0, 0)
    a.se_vy(4, 0)
    a.jp("move_left")
    # Moving right.
    a.add_vx(3, 1)
    a.ld_vx(0, 51)
    a.se_vy(3, 0)
    a.jp("draw")
    a.ld_vx(4, 1)
    a.jp("draw")

    a.label("move_left")
    a.add_vx(3, 0xFF)
    a.ld_vx(0, 4)
    a.se_vy(3, 0)
    a.jp("draw")
    a.ld_vx(4, 0)

    a.label("draw")
    a.cls()
    # 48px bar made of three 16px tiles.
    a.ld_i("bar")
    a.ld_vx(1, 4)
    a.ld_vx(2, 20)
    a.drw(1, 2, 1)
    a.ld_vx(1, 20)
    a.drw(1, 2, 1)
    a.ld_vx(1, 36)
    a.drw(1, 2, 1)
    # Target zone.
    a.ld_i("zone")
    a.ld_vy(1, 5)
    a.ld_vx(2, 19)
    a.drw(1, 2, 3)
    # Needle.
    a.ld_i("needle")
    a.ld_vy(1, 3)
    a.ld_vx(2, 16)
    a.drw(1, 2, 9)
    a.ld_f(6)
    a.ld_vx(1, 2)
    a.ld_vx(2, 2)
    a.drw(1, 2, 5)
    a.ld_f(7)
    a.ld_vx(1, 56)
    a.ld_vx(2, 2)
    a.drw(1, 2, 5)

    a.save_bank(8)
    sync_tail(a, "main", "wait")

    a.label("check_trigger")
    # Inside if markerX >= zoneX ...
    a.ld_vy(0, 3)
    a.sub_vy(0, 5)
    a.se_vx(0x0F, 0)
    a.jp("check_second")
    a.jp("miss_hit")
    a.label("check_second")
    # ... and zoneX + 11 >= markerX
    a.ld_vy(0, 5)
    a.add_vx(0, 11)
    a.sub_vy(0, 3)
    a.se_vx(0x0F, 0)
    a.jp("hit")
    a.jp("miss_hit")
    a.label("hit")
    a.add_vx(6, 1)
    a.ld_vx(0, 3)
    a.ld_st(0)
    a.rnd(5, 0x1B)
    a.add_vx(5, 10)
    a.jp("after_trigger")
    a.label("miss_hit")
    a.add_vx(7, 1)
    a.jp("after_trigger")

    a.label("bar")
    a.db([0xFF, 0xFF])
    a.label("zone")
    a.db([0xFF, 0xF0, 0xFF, 0xF0, 0xFF, 0xF0])
    a.label("needle")
    a.db([0x80] * 9)
    return a.finish()


ROMS = [
    {
        "id": "pong",
        "title": "Pocket Pong",
        "blurb": "A one-paddle rally. Keep the dot alive.",
        "controls": "↑ ↓ move · A serves",
        "note": "Rally count on the left, misses on the right.",
        "lcd": {"bg": "#17251c", "fg": "#c9f06a", "glow": "#8fd94a"},
        "bytes": build_pong(),
    },
    {
        "id": "starfall",
        "title": "Starfall",
        "blurb": "Catch the falling bits in your basket.",
        "controls": "← → move the basket",
        "note": "Catches on the left, drops on the right.",
        "lcd": {"bg": "#2a1d1a", "fg": "#ffd166", "glow": "#f7a93b"},
        "bytes": build_starfall(),
    },
    {
        "id": "bytebeat",
        "title": "Byte Beat",
        "blurb": "Tap A when the needle crosses the bright block.",
        "controls": "A taps · release, then press again",
        "note": "Hits on the left, misses on the right.",
        "lcd": {"bg": "#10222c", "fg": "#84e9ff", "glow": "#3ec7e8"},
        "bytes": build_bytebeat(),
    },
]


def main():
    root = pathlib.Path(__file__).resolve().parent.parent
    out_js = root / "docs" / "pocket8-roms.js"
    out_dir = root / "docs" / "assets" / "roms"
    out_dir.mkdir(parents=True, exist_ok=True)
    payload = []
    for rom in ROMS:
        blob = rom["bytes"]
        (out_dir / (rom["id"] + ".ch8")).write_bytes(blob)
        payload.append({
            "id": rom["id"],
            "title": rom["title"],
            "blurb": rom["blurb"],
            "controls": rom["controls"],
            "note": rom["note"],
            "lcd": rom["lcd"],
            "length": len(blob),
            "base64": base64.b64encode(blob).decode("ascii"),
        })
        print(f"{rom['id']:9s} {len(blob):4d} bytes")
    text = (
        "/* Generated by tools/build_roms.py. Original homebrew for TwiShell's Pocket-8. */\n"
        "window.POCKET8_ROMS = " + json.dumps(payload, indent=2) + ";\n"
    )
    out_js.write_text(text)
    print("Wrote", out_js.relative_to(root), f"({len(text)} chars)")


if __name__ == "__main__":
    main()
