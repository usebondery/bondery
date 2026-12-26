import assert from "node:assert/strict";
import { test as it } from "node:test";
import { captureArgs, finishArgs } from "./openai-demo-video.mjs";

const WHOLE_SCREEN = /^ddagrab=framerate=30,hwdownload/u;
const ONE_AREA = /:offset_x=0:offset_y=10:video_size=2880x1700,/u;
const MASKED_CHAIN = /^\[0:v\]drawbox=x=1:y=2:w=3:h=4:color=black:t=fill,scale=/u;
const DRAWBOX = /drawbox/u;
const WHOLE_NUMBERS = /whole numbers/u;
const NO_CLIPS = /no clips/u;
const CLIP_NAME = /Clip name/u;

const filterOf = (args) => args[args.indexOf("-filter_complex") + 1];

it("captures the whole screen, or one area of it", () => {
  assert.match(filterOf(captureArgs("out.mkv")), WHOLE_SCREEN);
  assert.match(filterOf(captureArgs("out.mkv", "0,10,2880,1700")), ONE_AREA);
  assert.throws(() => captureArgs("out.mkv", "0,10,wide,1700"), WHOLE_NUMBERS);
});

it("trims, masks and joins the clips in order", () => {
  const args = finishArgs(
    {
      clips: [
        { clip: "one", end: 9, masks: [{ h: 4, w: 3, x: 1, y: 2 }], start: 2 },
        { clip: "two" },
      ],
    },
    "out.mp4",
  );

  assert.deepEqual(args.slice(4, 9), ["-ss", "2", "-to", "9", "-i"]);
  assert.equal(args.filter((arg) => arg === "-i").length, 2);
  const [first, second, concat] = filterOf(args).split(";");
  assert.match(first, MASKED_CHAIN);
  assert.doesNotMatch(second, DRAWBOX);
  assert.equal(concat, "[v0][v1]concat=n=2:v=1:a=0[out]");
});

it("refuses values that would change the ffmpeg command", () => {
  assert.throws(() => finishArgs({ clips: [] }, "out.mp4"), NO_CLIPS);
  assert.throws(() => finishArgs({ clips: [{ clip: "../one" }] }, "out.mp4"), CLIP_NAME);
  assert.throws(
    () => finishArgs({ clips: [{ clip: "one", masks: [{ x: "0,crop" }] }] }, "out.mp4"),
    WHOLE_NUMBERS,
  );
});
