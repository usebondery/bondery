# OpenAI demo video

The agent records the review video with ffmpeg through `scripts/release/openai-demo-video.mjs` (Windows, ffmpeg 6.0 or later). A human signs in to accounts, uploads the video and submits it.

## Before you record

- A production reviewer account with sample data ([openai-submission.md](./openai-submission.md)). Production imports the sample file of its own release, so release a changed sample file first and then create the account.
- ChatGPT, signed in in a separate browser profile, with the plugin connected: `chatgpt.com/plugins` → **+** → **Add custom MCP server** → the URL that ends in `/mcp` → **Create as a plugin**. Type `@` to select it.
- A mailbox that you control for the contact card case. That case sends a real email.
- Windows **Do not disturb** on, and the browser in full screen. The recorder captures the whole primary screen.

## Scenes

Record one clip for each test case. Take the prompts and the expected results from `extensions.com.openai.review.test_cases` in `llm-plugins/openai/plugin.json`. Name the clips `p1` to `p5` and `n1` to `n3`.

## Record

```bash
node scripts/release/openai-demo-video.mjs start p1   # stays in the foreground: run it in the background
node scripts/release/openai-demo-video.mjs stop       # from a second shell
```

Add `--area x,y,width,height` to record one part of the screen. A clip stops by itself after 15 minutes. Clips go to `.temp/openai-demo/clips/`.

On Windows, computer use cannot type into a window in the background. Ask before you take the foreground.

## Cut, mask and join

Write `.temp/openai-demo/edit.json`. The clips join in this order:

```json
{
  "clips": [
    { "clip": "p1", "start": 2, "end": 45, "masks": [{ "x": 0, "y": 0, "w": 600, "h": 80 }] },
    { "clip": "p2" }
  ]
}
```

Times are seconds. Mask coordinates are pixels of the recorded clip, which can be larger than the screen size that Windows shows. A mask covers its area for the full entry: list a clip twice to change the masks during it.

Mask the reviewer email address. A person who knows it can sign in to the account.

```bash
node scripts/release/openai-demo-video.mjs finish .temp/openai-demo/edit.json
```

The result is `.temp/openai-demo/openai-demo.mp4` (1920×1200, no sound). Look at frames of the result before the upload.

## Upload

Upload the MP4 to a place that the reviewer can open without an account, for example an unlisted video. Put the `https` URL in `review.demo_recording_url` in `plugin.config.json`, or enter it in the portal.

## Before a retake

Delete the data that the last take saved: the interaction with Sam Patel.
