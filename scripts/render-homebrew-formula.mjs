import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const version = process.env.PROTACTION_VERSION;
const repository = process.env.PROTACTION_REPOSITORY ?? "marcoabate-ck/protaction";

if (version === undefined || version.length === 0) {
  throw new Error("PROTACTION_VERSION is required.");
}

const bundlePath = resolve("release", "protaction.mjs");
const sha256 = createHash("sha256").update(readFileSync(bundlePath)).digest("hex");
const formula = `class Protaction < Formula
  desc "Terminal-first supply chain guard for package manager workflows"
  homepage "https://github.com/${repository}"
  url "https://github.com/${repository}/releases/download/v${version}/protaction.mjs"
  sha256 "${sha256}"
  license "MIT"

  depends_on "node"

  def install
    bin.install "protaction.mjs" => "protaction"
  end

  test do
    assert_match "Protaction", shell_output("#{bin}/protaction --help")
  end
end
`;

mkdirSync(resolve("Formula"), { recursive: true });
writeFileSync(resolve("Formula", "protaction.rb"), formula);
