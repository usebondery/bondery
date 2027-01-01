import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canShareVcardFile, createVcardFile, shareVcardFile } from "./vcardFile";

const FILE = createVcardFile(new Blob(["BEGIN:VCARD"]), [{ firstName: "Ada", id: "1" }]);

function browser({ isTouch = true, navigator = {} }: { isTouch?: boolean; navigator?: object }) {
  return { matchMedia: () => ({ matches: isTouch }), navigator } as unknown as Window;
}

describe("createVcardFile", () => {
  it("names the file after the person", () => {
    const nameFor = (firstName: string | null, lastName: string | null) =>
      createVcardFile(new Blob([]), [{ firstName, id: "1", lastName }]).name;
    assert.equal(nameFor("Ada", "Lovelace"), "Ada_Lovelace.vcf");
    assert.equal(nameFor("Ada", null), "Ada.vcf");
    assert.equal(nameFor("", "Lovelace"), "Lovelace.vcf");
    assert.equal(nameFor(null, null), "contact.vcf");
    assert.equal(nameFor("A/B", "C:D"), "A_B_C_D.vcf");
  });

  it("names a file of several people after their number", () => {
    const people = [{ firstName: "Ada", id: "1" }, { id: "2" }];
    assert.equal(createVcardFile(new Blob([]), people).name, "contacts_2.vcf");
  });

  it("drops the charset, because a share sheet matches the plain type", () => {
    const content = new Blob([], { type: "text/vcard; charset=utf-8" });
    assert.equal(createVcardFile(content, [{ id: "1" }]).type, "text/vcard");
  });
});

describe("canShareVcardFile", () => {
  const canShare = () => true;

  it("is true on a touch device that accepts the file", () => {
    assert.equal(canShareVcardFile(browser({ navigator: { canShare } })), true);
  });

  it("is false in Chromium, which says yes and then refuses a vCard", () => {
    assert.equal(canShareVcardFile(browser({ navigator: { canShare, userAgentData: {} } })), false);
  });

  it("is false on a computer, without support, and when the file is not accepted", () => {
    assert.equal(canShareVcardFile(browser({ isTouch: false, navigator: { canShare } })), false);
    assert.equal(canShareVcardFile(browser({})), false);
    assert.equal(canShareVcardFile(browser({ navigator: { canShare: () => false } })), false);
  });
});

describe("shareVcardFile", () => {
  const failWith = (name: string) => () => Promise.reject(new DOMException("", name));

  it("tells a share, a closed sheet and a refusal apart", async () => {
    assert.equal(await shareVcardFile(FILE, () => Promise.resolve()), "shared");
    assert.equal(await shareVcardFile(FILE, failWith("AbortError")), "closed");
    assert.equal(await shareVcardFile(FILE, failWith("NotAllowedError")), "refused");
  });

  it("passes on every other error", async () => {
    await assert.rejects(shareVcardFile(FILE, failWith("DataError")));
  });
});
