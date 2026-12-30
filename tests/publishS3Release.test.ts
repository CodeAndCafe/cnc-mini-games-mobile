import { describe, expect, it } from 'vitest';
import {
  awsUriEncode,
  buildPathStyleUri,
  buildPublicObjectUrl,
  buildReleaseManifest,
  extractSignerSha256FromTracking,
  parseBuildGradleMetadata,
  parseEnvFileContent,
  sha256Hex,
  signS3Request,
} from '../scripts/publish-s3-release.mjs';

describe('publish-s3-release helpers', () => {
  it('encodes RFC 3986 URIs matching cnc-blog-backend SigV4', () => {
    expect(awsUriEncode('blog/images/1700-hello world_~1.png', false)).toBe(
      'blog/images/1700-hello%20world_~1.png',
    );
    expect(awsUriEncode('a/b+c%20d', true)).toBe('a%2Fb%2Bc%2520d');
    expect(awsUriEncode('blog/images/ảnh.png', false)).toBe(
      'blog/images/%E1%BA%A3nh.png',
    );
    expect(buildPathStyleUri('', 'cnc-mini-games', 'releases/android/latest.json')).toBe(
      '/cnc-mini-games/releases/android/latest.json',
    );
    expect(buildPathStyleUri('', 'cnc-mini-games', '')).toBe('/cnc-mini-games');
  });

  it('signs path-style AWS SigV4 requests with User-Agent excluded from SignedHeaders', () => {
    const now = new Date('2026-12-15T10:30:00Z');
    const signed = signS3Request({
      endpoint: 'https://s3.codeandcafe.com',
      region: 'us-east-1',
      accessKeyId: 'AKIAIOSFODNN7EXAMPLE',
      secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
      method: 'PUT',
      bucket: 'cnc-mini-games',
      key: 'releases/android/cnc-mini-games-v1.0.0-release.apk',
      payload: Buffer.from('apk-bytes'),
      contentType: 'application/vnd.android.package-archive',
      cacheControl: 'public, max-age=31536000, immutable',
      now,
    });

    expect(signed.url).toBe(
      'https://s3.codeandcafe.com/cnc-mini-games/releases/android/cnc-mini-games-v1.0.0-release.apk',
    );
    expect(signed.amzDate).toBe('20261215T103000Z');
    expect(signed.payloadHash).toBe(sha256Hex(Buffer.from('apk-bytes')));
    expect(signed.signedHeaders).toBe(
      'cache-control;content-type;host;x-amz-content-sha256;x-amz-date',
    );
    expect(signed.headers['User-Agent']).toBe('cnc-mini-games-release/1.0');
    expect(signed.headers.Authorization).toContain(
      'Credential=AKIAIOSFODNN7EXAMPLE/20261215/us-east-1/s3/aws4_request',
    );
    expect(signed.headers.Authorization).not.toContain('user-agent');
  });

  it('avoids duplicating bucket segment in public URLs', () => {
    expect(
      buildPublicObjectUrl(
        'https://s3.codeandcafe.com',
        'cnc-mini-games',
        'releases/android/latest.json',
      ),
    ).toBe('https://s3.codeandcafe.com/cnc-mini-games/releases/android/latest.json');
    expect(
      buildPublicObjectUrl(
        'https://s3.codeandcafe.com/cnc-mini-games/',
        'cnc-mini-games',
        'releases/android/latest.json',
      ),
    ).toBe('https://s3.codeandcafe.com/cnc-mini-games/releases/android/latest.json');
  });

  it('builds cnc-blog-compatible latest.json manifest without em/en dashes', () => {
    const gradleMeta = parseBuildGradleMetadata(`
      defaultConfig {
        applicationId = "com.codeandcafe.minigames"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
      }
    `);
    const signer = extractSignerSha256FromTracking(
      '- **Signer SHA-256**: `0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef`',
    );
    const { manifest, versionedKey, latestKey, manifestKey } = buildReleaseManifest({
      gradleMeta,
      fileName: 'cnc-mini-games-v1.0.0-release.apk',
      sizeBytes: 3880000,
      sha256: 'a'.repeat(64),
      signerSha256: signer,
      publicBaseUrl: 'https://s3.codeandcafe.com',
      bucket: 'cnc-mini-games',
      keyPrefix: 'releases/android',
      releaseDate: '2026-12-30',
      publishedAt: '2026-12-30T00:45:00Z',
    });

    expect(versionedKey).toBe('releases/android/cnc-mini-games-v1.0.0-release.apk');
    expect(latestKey).toBe('releases/android/cnc-mini-games-latest.apk');
    expect(manifestKey).toBe('releases/android/latest.json');
    expect(manifest.appName).toBe('Code & Cafe Mini-Games');
    expect(manifest.packageId).toBe('com.codeandcafe.minigames');
    expect(manifest.signerSha256).toBe(signer);
    expect(manifest.signingSchemes).toEqual(['v1', 'v2', 'v3']);
    expect(manifest.changelog.vi.length).toBeGreaterThan(0);
    const serialized = JSON.stringify(manifest);
    expect(serialized).not.toMatch(/[\u2013\u2014]/);
  });

  it('parses local ~/.secrets/s3-release.env files cleanly while ignoring comments', () => {
    const parsed = parseEnvFileContent(
      '# S3 release env\nS3_ENDPOINT=https://s3.codeandcafe.com\nS3_ACCESS_KEY_ID="TESTKEY"\nS3_SECRET_ACCESS_KEY=\'TESTSECRET\'\n',
    );
    expect(parsed.S3_ENDPOINT).toBe('https://s3.codeandcafe.com');
    expect(parsed.S3_ACCESS_KEY_ID).toBe('TESTKEY');
    expect(parsed.S3_SECRET_ACCESS_KEY).toBe('TESTSECRET');
  });
});
