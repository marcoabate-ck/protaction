class Protaction < Formula
  desc "Terminal-first supply chain guard for package manager workflows"
  homepage "https://github.com/marcoabate-ck/protaction"
  url "https://github.com/marcoabate-ck/protaction/releases/download/v0.1.0/protaction.mjs"
  sha256 "c344ab996402a62b1d997b92436d4f16c1650bad2281901dc7f2e8e54d332d7c"
  license "MIT"

  depends_on "node"

  def install
    bin.install "protaction.mjs" => "protaction"
  end

  test do
    assert_match "Protaction", shell_output("#{bin}/protaction --help")
  end
end
