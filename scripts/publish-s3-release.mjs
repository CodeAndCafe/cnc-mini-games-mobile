#!/usr/bin/env node
/**
 * Publishes the signed Android release APK and `latest.json` manifest to
 * SeaweedFS / S3-compatible object storage (`https://s3.codeandcafe.com`)
 * using zero external dependencies (Node built-in `node:crypto` + `fetch`).
 *
 * AWS SigV4 path-style signing matches `cnc-blog-backend/go/app/internal/s3/s3.go`:
 * sends an explicit `User-Agent` and intentionally excludes `user-agent` from
 * `SignedHeaders` for Cloudflare WAF / Browser Integrity Check compatibility.
 *
 * Usage:
 *   node scripts/publish-s3-release.mjs --dry-run
 *   S3_ACCESS_KEY_ID=... S3_SECRET_ACCESS_KEY=... node scripts/publish-s3-release.mjs --ensure-bucket
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MOBILE_ROOT = path.resolve(__dirname, '..');

const USER_AGENT = 'cnc-mini-games-release/1.0';
const AWS_EMPTY_SHA256 =
  'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
const DEFAULT_S3_ENDPOINT = 'https://s3.codeandcafe.com';
const DEFAULT_S3_PUBLIC_URL = 'https://s3.codeandcafe.com';
const DEFAULT_S3_BUCKET = 'cnc-blog';
const DEFAULT_S3_KEY_PREFIX = 'releases/android/mini-games';
const DEFAULT_S3_REGION = 'us-east-1';

const APK_CONTENT_TYPE = 'application/vnd.android.package-archive';
const JSON_CONTENT_TYPE = 'application/json; charset=utf-8';
const CACHE_CONTROL_IMMUTABLE = 'public, max-age=31536000, immutable';
const CACHE_CONTROL_MUTABLE = 'public, max-age=300';

const DEFAULT_S3_ENV_FILES = [
  path.join(os.homedir(), '.secrets', 's3-release-mini-games.env'),
  path.join(os.homedir(), '.secrets', 's3-release.env'),
];

const DEFAULT_CHANGELOG_VI = [
  'Ra mắt tựa game thứ 7: Bầu Cua Tôm Cá 3D Studio-HD với 3 xúc xắc 3D, chạm kéo Nặn Bát chân thực, 3 chế độ chơi Tết (Tết Truyền Thống, Lễ Hội Nổ Hũ, Làm Cái Tranh Tài), Hũ Nổ Lì Xì Tam Bảo, 3 Thẻ Phép Tết, hỗ trợ 2-8 người chơi cùng 12 tài nguyên đồ họa .webp offline.',
  'Nâng cấp toàn diện Bảng Xếp Hạng & Bậc Hạng v2: ra mắt Bảng Vàng Tổng Arcade hợp nhất 7 tựa game theo Điểm Sức Mạnh, hệ thống 7 bậc hạng ELO từ Đồng đến Thách Đấu, lọc chế độ/tìm kiếm người chơi và hiển thị thứ hạng trực tiếp trong màn Tài khoản.',
  'Mở rộng Mèo Nổ Đại Chiến HD lên Party Pack 2-10 người chơi với bộ bài tự co giãn mượt mà trên điện thoại, đồng thời cân bằng lại 3 Boss cuối Gunny II (Vua Bom Mathias, Nữ Hoàng Băng Giá, Hắc Long Hủy Diệt) và hiển thị rõ ràng cơ chế Boss, hiệu ứng chiến trường, thanh trạng thái bất lợi cùng lý do mất máu/hạ gục chính xác (đóng gói offline trọn bộ 143 ảnh .webp).',
];

export function parseEnvFileContent(text) {
  const out = {};
  for (const rawLine of String(text || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (key) out[key] = val;
  }
  return out;
}

export function loadS3EnvDefaults(envFilePath = process.env.S3_ENV_FILE || '') {
  const candidates = envFilePath ? [envFilePath] : DEFAULT_S3_ENV_FILES;
  for (const candidate of candidates) {
    if (!candidate || !fs.existsSync(candidate)) {
      continue;
    }
    const parsed = parseEnvFileContent(fs.readFileSync(candidate, 'utf8'));
    for (const [k, v] of Object.entries(parsed)) {
      if (!process.env[k] && v) {
        process.env[k] = v;
      }
    }
    return true;
  }
  return false;
}

export function awsUriEncode(input, encodeSlash = true) {
  let out = '';
  const bytes = Buffer.from(String(input), 'utf8');
  for (const b of bytes) {
    const isUnreserved =
      (b >= 0x41 && b <= 0x5a) || // A-Z
      (b >= 0x61 && b <= 0x7a) || // a-z
      (b >= 0x30 && b <= 0x39) || // 0-9
      b === 0x2d || // -
      b === 0x5f || // _
      b === 0x2e || // .
      b === 0x7e; // ~
    if (isUnreserved || (!encodeSlash && b === 0x2f)) {
      out += String.fromCharCode(b);
    } else {
      out += `%${b.toString(16).toUpperCase().padStart(2, '0')}`;
    }
  }
  return out;
}

export function sha256Hex(data) {
  if (!data || data.length === 0) {
    return AWS_EMPTY_SHA256;
  }
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key, msg) {
  return crypto.createHmac('sha256', key).update(msg, 'utf8').digest();
}

export function parseEndpointHostAndBasePath(endpoint) {
  let parsed;
  try {
    parsed = new URL(endpoint);
  } catch (err) {
    throw new Error(`Invalid S3_ENDPOINT URL (${endpoint}): ${err.message}`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`S3_ENDPOINT must use http:// or https:// (${endpoint})`);
  }
  if (!parsed.hostname) {
    throw new Error(`S3_ENDPOINT is missing host (${endpoint})`);
  }
  const isDefaultPort =
    (parsed.protocol === 'http:' && parsed.port === '80') ||
    (parsed.protocol === 'https:' && parsed.port === '443');
  const hostHeader =
    parsed.port && !isDefaultPort ? `${parsed.hostname}:${parsed.port}` : parsed.hostname;
  const basePath = parsed.pathname.replace(/\/+$/, '');
  const origin = `${parsed.protocol}//${hostHeader}`;
  return { origin, hostHeader, basePath };
}

export function buildPathStyleUri(basePath, bucket, key = '') {
  const encodedBucket = awsUriEncode(bucket, true);
  const trimmedKey = String(key).replace(/^\/+/, '');
  const suffix = trimmedKey
    ? `/${encodedBucket}/${awsUriEncode(trimmedKey, false)}`
    : `/${encodedBucket}`;
  return basePath ? `${basePath}${suffix}` : suffix;
}

export function formatAmzDate(date = new Date()) {
  const iso = date.toISOString();
  // YYYYMMDDTHHMMSSZ
  const amzDate = iso.replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const dateStamp = amzDate.slice(0, 8);
  return { amzDate, dateStamp };
}

/**
 * Computes AWS SigV4 path-style request headers matching `cnc-blog-backend`.
 * Intentionally excludes `user-agent` from `SignedHeaders`.
 */
export function signS3Request({
  endpoint,
  region,
  accessKeyId,
  secretAccessKey,
  method,
  bucket,
  key = '',
  payload = Buffer.alloc(0),
  contentType = '',
  cacheControl = '',
  now = new Date(),
}) {
  const { origin, hostHeader, basePath } = parseEndpointHostAndBasePath(endpoint);
  const { amzDate, dateStamp } = formatAmzDate(now);
  const payloadHash = sha256Hex(payload);
  const canonicalUri = buildPathStyleUri(basePath, bucket, key);
  const url = `${origin}${canonicalUri}`;

  const canonicalEntries = [];
  if (cacheControl && cacheControl.trim()) {
    canonicalEntries.push(['cache-control', cacheControl.trim()]);
  }
  if (contentType && contentType.trim()) {
    canonicalEntries.push(['content-type', contentType.trim()]);
  }
  canonicalEntries.push(['host', hostHeader]);
  canonicalEntries.push(['x-amz-content-sha256', payloadHash]);
  canonicalEntries.push(['x-amz-date', amzDate]);
  canonicalEntries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));

  const canonicalHeaders = canonicalEntries.map(([k, v]) => `${k}:${v}\n`).join('');
  const signedHeaders = canonicalEntries.map(([k]) => k).join(';');

  const canonicalRequest = [
    method.toUpperCase(),
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${region}/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(Buffer.from(canonicalRequest, 'utf8')),
  ].join('\n');

  const kDate = hmacSha256(Buffer.from(`AWS4${secretAccessKey}`, 'utf8'), dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, 's3');
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = hmacSha256(kSigning, stringToSign).toString('hex');

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const headers = {
    'User-Agent': USER_AGENT,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
    Authorization: authorization,
  };
  if (contentType && contentType.trim()) {
    headers['Content-Type'] = contentType.trim();
  }
  if (cacheControl && cacheControl.trim()) {
    headers['Cache-Control'] = cacheControl.trim();
  }

  return {
    url,
    canonicalUri,
    amzDate,
    payloadHash,
    signedHeaders,
    headers,
  };
}

export function buildPublicObjectUrl(publicBaseUrl, bucket, key) {
  const cleanBase = String(publicBaseUrl).trim().replace(/\/+$/, '');
  const cleanBucket = String(bucket).trim().replace(/^\/+|\/+$/g, '');
  const cleanKey = String(key).trim().replace(/^\/+/, '');
  const encodedBucket = awsUriEncode(cleanBucket, true);
  const encodedKey = awsUriEncode(cleanKey, false);
  const bucketSuffix = `/${encodedBucket}`;
  if (cleanBase.endsWith(bucketSuffix)) {
    return `${cleanBase}/${encodedKey}`;
  }
  return `${cleanBase}/${encodedBucket}/${encodedKey}`;
}

export function parseBuildGradleMetadata(gradleText) {
  const matchStr = (name) => {
    const m = gradleText.match(new RegExp(`${name}\\s*=\\s*"([^"]+)"`));
    return m ? m[1].trim() : '';
  };
  const matchInt = (name) => {
    const m = gradleText.match(new RegExp(`${name}\\s*=\\s*(\\d+)`));
    return m ? Number.parseInt(m[1], 10) : 0;
  };
  return {
    packageId: matchStr('applicationId') || 'com.codeandcafe.minigames',
    versionName: matchStr('versionName') || '1.0.0',
    versionCode: matchInt('versionCode') || 1,
    minSdk: matchInt('minSdk') || 26,
    targetSdk: matchInt('targetSdk') || 35,
  };
}

export function extractSignerSha256FromTracking(trackingText) {
  const m = trackingText.match(/Signer\s+SHA-256\*\*:\s*`([a-f0-9]{64})`/i);
  return m ? m[1].toLowerCase() : '';
}

function normalizeKeyPrefix(raw) {
  const cleaned = String(raw || DEFAULT_S3_KEY_PREFIX)
    .trim()
    .replace(/^\/+|\/+$/g, '');
  if (!cleaned || cleaned.includes('..')) {
    throw new Error(`Invalid S3_KEY_PREFIX: ${raw}`);
  }
  return cleaned;
}

export function buildReleaseManifest({
  gradleMeta,
  fileName,
  sizeBytes,
  sha256,
  signerSha256,
  publicBaseUrl,
  bucket,
  keyPrefix,
  releaseDate,
  publishedAt,
  changelogVi = DEFAULT_CHANGELOG_VI,
}) {
  const versionedKey = `${keyPrefix}/${fileName}`;
  const latestKey = `${keyPrefix}/cnc-mini-games-latest.apk`;
  const manifestKey = `${keyPrefix}/latest.json`;

  const manifest = {
    appName: 'Code & Cafe Mini-Games',
    packageId: gradleMeta.packageId,
    version: gradleMeta.versionName,
    versionName: gradleMeta.versionName,
    versionCode: gradleMeta.versionCode,
    releaseDate,
    publishedAt,
    fileName,
    downloadUrl: buildPublicObjectUrl(publicBaseUrl, bucket, versionedKey),
    latestUrl: buildPublicObjectUrl(publicBaseUrl, bucket, latestKey),
    manifestUrl: buildPublicObjectUrl(publicBaseUrl, bucket, manifestKey),
    sizeBytes,
    sha256: sha256.toLowerCase(),
    minSdk: gradleMeta.minSdk,
    targetSdk: gradleMeta.targetSdk,
    minAndroid: `Android ${gradleMeta.minSdk === 26 ? '8.0+' : `API ${gradleMeta.minSdk}+`}`,
    signingSchemes: ['v1', 'v2', 'v3'],
    changelog: {
      vi: changelogVi,
    },
  };
  if (signerSha256 && /^[a-f0-9]{64}$/i.test(signerSha256)) {
    manifest.signerSha256 = signerSha256.toLowerCase();
  }
  return {
    versionedKey,
    latestKey,
    manifestKey,
    manifest,
  };
}

function parseCliArgs(argv) {
  const opts = {
    dryRun: false,
    ensureBucket: false,
    apkPath: '',
    manifestOut: '',
    signerSha256: '',
    releaseDate: '',
    publishedAt: '',
    changelogFile: '',
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dry-run') {
      opts.dryRun = true;
    } else if (arg === '--ensure-bucket') {
      opts.ensureBucket = true;
    } else if (arg === '--apk' && argv[i + 1]) {
      opts.apkPath = argv[++i];
    } else if (arg === '--manifest-out' && argv[i + 1]) {
      opts.manifestOut = argv[++i];
    } else if (arg === '--signer-sha256' && argv[i + 1]) {
      opts.signerSha256 = argv[++i];
    } else if (arg === '--release-date' && argv[i + 1]) {
      opts.releaseDate = argv[++i];
    } else if (arg === '--published-at' && argv[i + 1]) {
      opts.publishedAt = argv[++i];
    } else if (arg === '--changelog-file' && argv[i + 1]) {
      opts.changelogFile = argv[++i];
    } else if (arg === '--help' || arg === '-h') {
      console.log(
        [
          'Usage: node scripts/publish-s3-release.mjs [options]',
          '',
          'Options:',
          '  --dry-run                Generate latest.json locally and print upload plan (no S3 credentials needed)',
          '  --ensure-bucket          HEAD /{bucket} and PUT /{bucket} if 404 before uploading objects',
          '  --apk <path>             Path to signed release APK (default: release/cnc-mini-games-v<ver>-release.apk)',
          '  --manifest-out <path>    Local path to write generated latest.json (default: release/latest.json)',
          '  --signer-sha256 <hex>    64-char lowercase hex SHA-256 of release signing certificate',
          '  --release-date <date>    Release date YYYY-MM-DD (default: current UTC date)',
          '  --published-at <iso>     Publish timestamp YYYY-MM-DDTHH:MM:SSZ (default: current UTC time)',
          '',
          'Environment variables:',
          `  S3_ENDPOINT              Default: ${DEFAULT_S3_ENDPOINT}`,
          `  S3_PUBLIC_URL            Default: ${DEFAULT_S3_PUBLIC_URL}`,
          `  S3_BUCKET                Default: ${DEFAULT_S3_BUCKET}`,
          `  S3_KEY_PREFIX            Default: ${DEFAULT_S3_KEY_PREFIX}`,
          `  S3_REGION                Default: ${DEFAULT_S3_REGION}`,
          '  S3_ACCESS_KEY_ID         Required for live upload (or auto-loaded from ~/.secrets/s3-release.env)',
          '  S3_SECRET_ACCESS_KEY     Required for live upload (or auto-loaded from ~/.secrets/s3-release.env)',
          '  S3_ENV_FILE              Optional path to .env file with S3 credentials (default: ~/.secrets/s3-release.env)',
          '  APK_SIGNER_SHA256        Optional 64-hex signing cert SHA-256 override',
        ].join('\n'),
      );
      process.exit(0);
    } else {
      throw new Error(`Unknown CLI argument: ${arg}`);
    }
  }
  return opts;
}

async function s3Request({
  endpoint,
  region,
  accessKeyId,
  secretAccessKey,
  method,
  bucket,
  key = '',
  payload = Buffer.alloc(0),
  contentType = '',
  cacheControl = '',
}) {
  const signed = signS3Request({
    endpoint,
    region,
    accessKeyId,
    secretAccessKey,
    method,
    bucket,
    key,
    payload,
    contentType,
    cacheControl,
  });
  const init = {
    method: method.toUpperCase(),
    headers: signed.headers,
    redirect: 'manual',
  };
  if (method.toUpperCase() === 'PUT' && payload.length > 0) {
    init.body = payload;
  }
  const res = await fetch(signed.url, init);
  return { res, url: signed.url };
}

async function ensureBucketExists(cfg) {
  const { res: headRes } = await s3Request({
    ...cfg,
    method: 'HEAD',
    key: '',
  });
  if (headRes.status === 200) {
    console.log(`[s3] Bucket '${cfg.bucket}' already exists (HEAD 200).`);
    return;
  }
  if (headRes.status !== 404) {
    const body = await headRes.text().catch(() => '');
    throw new Error(
      `HEAD bucket '${cfg.bucket}' failed with HTTP ${headRes.status}: ${body.slice(0, 300)}`,
    );
  }
  console.log(`[s3] Bucket '${cfg.bucket}' returned 404; creating via PUT /${cfg.bucket}...`);
  const { res: putRes } = await s3Request({
    ...cfg,
    method: 'PUT',
    key: '',
  });
  if (putRes.status !== 200 && putRes.status !== 204 && putRes.status !== 409) {
    const body = await putRes.text().catch(() => '');
    throw new Error(
      `PUT bucket '${cfg.bucket}' failed with HTTP ${putRes.status}: ${body.slice(0, 300)}`,
    );
  }
  console.log(`[s3] Bucket '${cfg.bucket}' ready (PUT ${putRes.status}).`);
}

async function uploadObject(cfg, item) {
  const { res } = await s3Request({
    ...cfg,
    method: 'PUT',
    key: item.key,
    payload: item.body,
    contentType: item.contentType,
    cacheControl: item.cacheControl,
  });
  if (res.status < 200 || res.status >= 300) {
    const errText = await res.text().catch(() => '');
    throw new Error(
      `PUT ${item.key} failed with HTTP ${res.status}: ${errText.slice(0, 300)}`,
    );
  }
  console.log(`[s3] Uploaded ${item.key} (${item.body.length} bytes) -> HTTP ${res.status}`);
}

async function verifyPublicRelease(manifest) {
  for (const labelUrl of [
    ['versioned APK', manifest.downloadUrl],
    ['latest APK', manifest.latestUrl],
  ]) {
    const [label, url] = labelUrl;
    const res = await fetch(url, {
      method: 'HEAD',
      headers: { 'User-Agent': USER_AGENT },
    });
    if (!res.ok) {
      throw new Error(`Public verify HEAD ${label} (${url}) failed: HTTP ${res.status}`);
    }
    const len = Number(res.headers.get('content-length') || '0');
    if (len > 0 && len !== manifest.sizeBytes) {
      throw new Error(
        `Public verify HEAD ${label} content-length mismatch: got ${len}, expected ${manifest.sizeBytes}`,
      );
    }
    console.log(`[verify] Public HEAD ${label} OK (HTTP ${res.status})`);
  }

  const res = await fetch(manifest.manifestUrl, {
    method: 'GET',
    headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
  });
  if (!res.ok) {
    throw new Error(
      `Public verify GET latest.json (${manifest.manifestUrl}) failed: HTTP ${res.status}`,
    );
  }
  const remote = await res.json();
  if (remote.sha256 !== manifest.sha256 || remote.sizeBytes !== manifest.sizeBytes) {
    throw new Error(
      `Public verify latest.json mismatch: sha256=${remote.sha256}, sizeBytes=${remote.sizeBytes}`,
    );
  }
  console.log(`[verify] Public GET latest.json OK (HTTP ${res.status}, sha256 verified)`);
}

async function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  const gradlePath = path.join(MOBILE_ROOT, 'android', 'app', 'build.gradle.kts');
  const gradleMeta = parseBuildGradleMetadata(fs.readFileSync(gradlePath, 'utf8'));

  const fileName = `cnc-mini-games-v${gradleMeta.versionName}-release.apk`;
  const apkPath = opts.apkPath
    ? path.resolve(opts.apkPath)
    : path.join(MOBILE_ROOT, 'release', fileName);
  if (!fs.existsSync(apkPath)) {
    throw new Error(`Signed release APK not found: ${apkPath}`);
  }

  const apkBuffer = fs.readFileSync(apkPath);
  const sizeBytes = apkBuffer.length;
  const sha256 = sha256Hex(apkBuffer);

  let signerSha256 = (opts.signerSha256 || process.env.APK_SIGNER_SHA256 || '')
    .trim()
    .replace(/:/g, '')
    .toLowerCase();
  if (!signerSha256) {
    const trackingPath = path.join(MOBILE_ROOT, 'release', 'BUILD_TRACKING.md');
    if (fs.existsSync(trackingPath)) {
      signerSha256 = extractSignerSha256FromTracking(fs.readFileSync(trackingPath, 'utf8'));
    }
  }
  if (signerSha256 && !/^[a-f0-9]{64}$/.test(signerSha256)) {
    throw new Error(`Invalid signer SHA-256 hex digest: ${signerSha256}`);
  }

  const endpoint = (process.env.S3_ENDPOINT || DEFAULT_S3_ENDPOINT).trim().replace(/\/+$/, '');
  const publicBaseUrl = (process.env.S3_PUBLIC_URL || DEFAULT_S3_PUBLIC_URL)
    .trim()
    .replace(/\/+$/, '');
  const bucket = (process.env.S3_BUCKET || DEFAULT_S3_BUCKET).trim().replace(/^\/+|\/+$/g, '');
  const keyPrefix = normalizeKeyPrefix(process.env.S3_KEY_PREFIX || DEFAULT_S3_KEY_PREFIX);
  const region = (process.env.S3_REGION || DEFAULT_S3_REGION).trim();

  const now = new Date();
  const publishedAt =
    opts.publishedAt.trim() || now.toISOString().replace(/\.\d{3}Z$/, 'Z');
  const releaseDate = opts.releaseDate.trim() || publishedAt.slice(0, 10);

  let changelogVi = DEFAULT_CHANGELOG_VI;
  if (opts.changelogFile) {
    const parsedChangelog = JSON.parse(fs.readFileSync(path.resolve(opts.changelogFile), 'utf8'));
    if (Array.isArray(parsedChangelog)) {
      changelogVi = parsedChangelog;
    } else if (parsedChangelog && Array.isArray(parsedChangelog.vi)) {
      changelogVi = parsedChangelog.vi;
    }
  }

  const { versionedKey, latestKey, manifestKey, manifest } = buildReleaseManifest({
    gradleMeta,
    fileName,
    sizeBytes,
    sha256,
    signerSha256,
    publicBaseUrl,
    bucket,
    keyPrefix,
    releaseDate,
    publishedAt,
    changelogVi,
  });

  const manifestJson = `${JSON.stringify(manifest, null, 2)}\n`;
  const manifestOutPath = opts.manifestOut
    ? path.resolve(opts.manifestOut)
    : path.join(MOBILE_ROOT, 'release', 'latest.json');
  fs.mkdirSync(path.dirname(manifestOutPath), { recursive: true });
  fs.writeFileSync(manifestOutPath, manifestJson, 'utf8');

  const uploadPlan = [
    {
      key: versionedKey,
      publicUrl: manifest.downloadUrl,
      contentType: APK_CONTENT_TYPE,
      cacheControl: CACHE_CONTROL_IMMUTABLE,
      body: apkBuffer,
    },
    {
      key: latestKey,
      publicUrl: manifest.latestUrl,
      contentType: APK_CONTENT_TYPE,
      cacheControl: CACHE_CONTROL_MUTABLE,
      body: apkBuffer,
    },
    {
      key: manifestKey,
      publicUrl: manifest.manifestUrl,
      contentType: JSON_CONTENT_TYPE,
      cacheControl: CACHE_CONTROL_MUTABLE,
      body: Buffer.from(manifestJson, 'utf8'),
    },
  ];

  console.log(`Generated manifest: ${manifestOutPath}`);
  console.log(
    `Release: ${manifest.appName} v${manifest.versionName} (code=${manifest.versionCode}) | ` +
      `size=${manifest.sizeBytes} B | sha256=${manifest.sha256}` +
      (manifest.signerSha256 ? ` | signerSha256=${manifest.signerSha256}` : ''),
  );
  console.log(`Target: endpoint=${endpoint} | bucket=${bucket} | region=${region} | prefix=${keyPrefix}`);
  for (const item of uploadPlan) {
    console.log(
      `  - PUT /${bucket}/${item.key} (${item.body.length} B)\n` +
        `    URL:           ${item.publicUrl}\n` +
        `    Content-Type:  ${item.contentType}\n` +
        `    Cache-Control: ${item.cacheControl}`,
    );
  }

  if (opts.dryRun) {
    console.log('[dry-run] Skipping live S3 upload (no credentials required).');
    return;
  }

  if (!process.env.S3_ACCESS_KEY_ID || !process.env.S3_SECRET_ACCESS_KEY) {
    loadS3EnvDefaults();
  }

  const accessKeyId = (process.env.S3_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (process.env.S3_SECRET_ACCESS_KEY || '').trim();
  if (!accessKeyId || !secretAccessKey) {
    throw new Error(
      `Missing S3_ACCESS_KEY_ID or S3_SECRET_ACCESS_KEY for live upload (set env vars or populate ${DEFAULT_S3_ENV_FILES.join(' or ')}).`,
    );
  }

  const s3Cfg = { endpoint, region, accessKeyId, secretAccessKey, bucket };
  if (opts.ensureBucket) {
    await ensureBucketExists(s3Cfg);
  }
  for (const item of uploadPlan) {
    await uploadObject(s3Cfg, item);
  }
  await verifyPublicRelease(manifest);
  console.log('[done] S3 Android release published and verified.');
}

const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isMain) {
  main().catch((err) => {
    console.error(`ERROR: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
}
