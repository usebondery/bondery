import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { htmlToMarkdown } from "#notes/htmlToMarkdown.js";
import { markdownToHtml } from "#notes/markdownToHtml.js";
import {
  collapsePersonMentionsFromEditor,
  expandPersonMentionsForEditor,
  extractPersonMentionIds,
} from "#notes/personMentionFormat.js";

describe("notes mention conversion", () => {
  it("preserves mention id and label through html → markdown → html", () => {
    const html =
      '<p><span data-type="mention" data-id="person-1" data-label="Jane Doe">@Jane Doe</span></p>';
    const markdown = htmlToMarkdown(html);
    assert.equal(markdown, "[@Jane Doe](bp://person/person-1)");
    assert.equal(
      markdownToHtml(markdown),
      '<p><span data-type="mention" data-id="person-1" data-label="Jane Doe">@Jane Doe</span></p>',
    );
  });

  it("keeps unlabeled mention tokens as wire format", () => {
    const html = '<p><span data-type="mention" data-id="person-1" data-label="">@</span></p>';
    assert.equal(htmlToMarkdown(html), "[[bp:person:person-1]]");
    assert.equal(
      markdownToHtml("[[bp:person:person-1]]"),
      '<p><span data-type="mention" data-id="person-1" data-label="">@</span></p>',
    );
  });

  it("matches mention spans when data-id comes before data-type", () => {
    const html = '<p><span data-id="person-1" data-type="mention" data-label="Ada">@Ada</span></p>';
    assert.equal(htmlToMarkdown(html), "[@Ada](bp://person/person-1)");
  });

  it("extracts unique person ids from tokens and markdown links", () => {
    assert.deepEqual(
      extractPersonMentionIds(
        "See [[bp:person:person-1]] and [@Ada](bp://person/person-2) and [[bp:person:person-1]]",
      ),
      ["person-1", "person-2"],
    );
  });

  it("converts mentions between the wire format and the editor format", () => {
    const wire = "Met [[bp:person:p1]] and [[bp:person:p2]].";
    const editor = "Met [@Ada [CTO](bp://person/p1) and [@](bp://person/p2).";
    const names = new Map([["p1", "Ada [CTO"]]);
    assert.equal(
      expandPersonMentionsForEditor(wire, (id) => names.get(id)),
      editor,
    );
    assert.equal(collapsePersonMentionsFromEditor(editor), wire);
  });

  it("leaves text that is not a complete mention as it is", () => {
    for (const text of [
      "[](bp://person/p1)",
      "[@Ada](bp://person/)",
      "[@Ada](bp://person/p1",
      "[[bp:person:]]",
      "[[bp:person:p1]",
    ]) {
      assert.equal(collapsePersonMentionsFromEditor(text), text);
      assert.deepEqual(extractPersonMentionIds(text), []);
    }
  });
});
