import assert from "node:assert/strict";
import test from "node:test";
import { isPrivateAddress, urlPolicyError } from "./safe-url";

test("SSRF policy rejects local and cloud metadata targets", () => {
  for (const url of [
    "http://127.0.0.1",
    "http://169.254.169.254/latest/meta-data",
    "http://10.0.0.1",
    "http://[::1]",
    "http://service.internal",
  ]) {
    assert.ok(urlPolicyError(url), `${url} should be rejected`);
  }
});

test("SSRF policy rejects non-web protocols and non-standard ports", () => {
  assert.ok(urlPolicyError("file:///etc/passwd"));
  assert.ok(urlPolicyError("http://example.com:8080"));
});

test("SSRF policy permits ordinary public web URLs", () => {
  assert.equal(urlPolicyError("https://example.com/path"), null);
  assert.equal(urlPolicyError("http://example.com"), null);
});

test("private-address detection covers IPv4-mapped IPv6", () => {
  assert.equal(isPrivateAddress("::ffff:192.168.1.20"), true);
  assert.equal(isPrivateAddress("8.8.8.8"), false);
});
