// The owner's iPhone Duo screen sizes, defined once. Measured in iOS Safari on 2026-11-14 (real device, toolbars showing).
// This file is the only place to change them: every app's flows.cjs and shots.cjs require it.
// width x height is the page's window.innerWidth x innerHeight in CSS px, DPR 3.
//   closed: folded shut, upright
//   open: unfolded, upright          openSideways: unfolded, turned
//   split: the open screen upright with another app beside this one (each gets about half of the width)
// Do NOT use screen.width/height: Safari reports 466x678 for every pose.
const duo = {
  closed: { width: 382, height: 588 },
  open: { width: 669, height: 735 },
  openSideways: { width: 951, height: 601 },
  split: { width: 385, height: 579 }
};

// closed sideways is not tested; the owner doesn't use it (2026-11-15)
// Reference size only: { width: 594, height: 466 }, safe-area bottom inset 34.

// Pages on the whole screen: the Lens browser and home screen apps. The page is not made narrower for the upright status
// strip (camera, clock, battery), which covers its top right corner, and Lens's own round buttons cover the bottom right.
// Measured on the owner's screenshots of 2026-12-24, at 100% zoom. Lens also zooms pages to 90%: 518 x 753 closed and
// 1057 x 721 open sideways in ruler.html, with safe areas t0 r0 b20 l0,
// its buttons showing, and the camera (but no clock) over the closed page. Home screen apps get t0 r84 b34 l0 open sideways.
// Open upright in Lens: no screenshot yet; others measured a top inset of 82 there. Used by test/strip.cjs.
const wholeScreen = {
  closed: { width: 466, height: 678, strip: { left: 389, bottom: 205 }, buttons: { left: 399, right: 449, top: 436, bottom: 650 } },
  openSideways: { width: 951, height: 669, strip: { left: 874, right: 932, bottom: 110 }, buttons: { left: 889, right: 940, top: 427, bottom: 641 } },
  // homeStrip: the clock and battery as the owner's home screen screenshot of 2026-12-25 shows them. There the page started about 82 below
  // the screen's top, so nothing of it lies under them; homeHeight is what that leaves (worked out, not measured).
  open: { width: 669, height: 951, strip: { left: 0, bottom: 82 }, homeStrip: { left: 545, bottom: 72 }, homeHeight: 869 }
};

// Screen pixels per CSS pixel.
const deviceScaleFactor = 3;

// Safe-area insets in CSS px (top, right, bottom, left; omitted = 0), as measured. Playwright cannot emulate env()
// insets, so these are only recorded here.
const insets = {
  closed: {},
  open: {},
  openSideways: { top: 14, bottom: 34 },
  split: {}
};

// Keyboard up in Safari, measured for the poses where it appears. pageHeight is window.innerHeight (the layout
// viewport, a little shorter than without the keyboard), visibleHeight is visualViewport.height, offsetTop is
// visualViewport.offsetTop (how far iOS has panned the page). width is the pose's width from duo.
const keyboard = {
  closed: { width: 382, pageHeight: 561, visibleHeight: 306, offsetTop: 250 },
  open: { width: 669, pageHeight: 735, visibleHeight: 435, offsetTop: 100 },
  openSideways: { width: 951, pageHeight: 599, visibleHeight: 253, offsetTop: 304 }
};

module.exports = { duo, wholeScreen, deviceScaleFactor, insets, keyboard };
