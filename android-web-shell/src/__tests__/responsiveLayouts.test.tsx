import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const SHELL_ROOT = path.resolve(__dirname, '..');
const COMPONENTS_ROOT = path.join(SHELL_ROOT, 'components');
const REPO_ROOT = path.resolve(SHELL_ROOT, '..', '..');

function readText(absPath: string): string {
  return fs.readFileSync(absPath, 'utf8');
}

function listFilesRecursive(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listFilesRecursive(full));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results;
}

describe('7-Game Mobile Responsive Layouts, Centered Landscape UX & Guardrails (#282)', () => {
  it('keeps Android native orientation unlocked, lifecycle-safe, and cutout-padded', () => {
    const manifest = readText(
      path.join(REPO_ROOT, 'android', 'app', 'src', 'main', 'AndroidManifest.xml'),
    );
    expect(manifest).not.toMatch(/screenOrientation\s*=\s*"portrait"/i);
    expect(manifest).toMatch(/configChanges="[^"]*orientation[^"]*screenSize/);

    const insetsKt = readText(
      path.join(
        REPO_ROOT,
        'android',
        'app',
        'src',
        'main',
        'java',
        'com',
        'codeandcafe',
        'minigames',
        'WebViewInsetsController.kt',
      ),
    );
    expect(insetsKt).toContain('displayCutout.left');
    expect(insetsKt).toContain('displayCutout.right');

    const hostKt = readText(
      path.join(
        REPO_ROOT,
        'android',
        'app',
        'src',
        'main',
        'java',
        'com',
        'codeandcafe',
        'minigames',
        'MobileWebViewHost.kt',
      ),
    );
    const configFn = hostKt.slice(
      hostKt.indexOf('fun onConfigurationChanged'),
      hostKt.indexOf('fun onResume'),
    );
    expect(configFn).not.toContain('reload(');
    expect(configFn).not.toContain('destroyWebView(');
  });

  it('applies horizontal env(safe-area-inset-left/right) in all 7 base game stylesheets', () => {
    const baseCssFiles = [
      'monopoly/MonopolyOverlay.css',
      'gunny/gunny.css',
      'ludo/LudoGameOverlay.css',
      'bomber/BomberGameOverlay.css',
      'uno/uno.css',
      'kittens/kittens.css',
      'baucua/baucua.css',
      'skygarden/skygarden.css',
      'board/boardOverlay.css',
    ];
    for (const rel of baseCssFiles) {
      const css = readText(path.join(COMPONENTS_ROOT, rel));
      expect(css, `${rel} missing safe-area-inset-left`).toContain('env(safe-area-inset-left');
      expect(css, `${rel} missing safe-area-inset-right`).toContain('env(safe-area-inset-right');
    }
  });

  it('has ZERO backdrop-filter and ZERO legacy amber across all 7 game stylesheets', () => {
    const legacyAmberHex = '#' + 'f59e0b';
    const cssFiles = listFilesRecursive(COMPONENTS_ROOT).filter((f) => f.endsWith('.css'));
    expect(cssFiles.length).toBeGreaterThanOrEqual(14);
    for (const absPath of cssFiles) {
      const rel = path.relative(COMPONENTS_ROOT, absPath);
      const css = readText(absPath);
      expect(css.toLowerCase(), `${rel} must not use backdrop-filter`).not.toContain(
        'backdrop-filter',
      );
      expect(css.toLowerCase(), `${rel} must not use legacy amber hex`).not.toContain(
        legacyAmberHex,
      );
      expect(css, `${rel} must not use legacy amber rgb`).not.toMatch(/245,\s*158,\s*11/);
    }
  });

  it('wires dedicated *Responsive.css modules into all 7 overlays without em/en dashes', () => {
    const pairs: Array<[string, string]> = [
      ['monopoly/MonopolyGameOverlay.tsx', 'monopoly/MonopolyResponsive.css'],
      ['ludo/LudoGameOverlay.tsx', 'ludo/ludoResponsive.css'],
      ['bomber/BomberGameOverlay.tsx', 'bomber/bomberResponsive.css'],
      ['gunny/GunnyGameOverlay.tsx', 'gunny/gunnyResponsive.css'],
      ['uno/UnoGameOverlay.tsx', 'uno/unoResponsive.css'],
      ['kittens/KittensGameOverlay.tsx', 'kittens/kittensResponsive.css'],
      ['baucua/BauCuaGameOverlay.tsx', 'baucua/baucuaResponsive.css'],
      ['skygarden/SkygardenGameOverlay.tsx', 'skygarden/skygardenResponsive.css'],
      ['board/BoardGameOverlay.tsx', 'board/boardResponsive.css'],
    ];

    for (const [tsxRel, cssRel] of pairs) {
      const tsx = readText(path.join(COMPONENTS_ROOT, tsxRel));
      const cssBase = path.basename(cssRel);
      expect(tsx, `${tsxRel} must import ./${cssBase}`).toContain(`'./${cssBase}'`);

      const css = readText(path.join(COMPONENTS_ROOT, cssRel));
      expect(css, `${cssRel} must define landscape media query`).toMatch(
        /@media\s*\(orientation:\s*landscape\)/,
      );
      expect(css, `${cssRel} must not contain Unicode em/en dashes`).not.toMatch(
        /[\u2013\u2014]/,
      );
    }
  });

  it('centers Monopoly, Ludo, and Bomber boards in 3-column landscape grids', () => {
    const mpCss = readText(path.join(COMPONENTS_ROOT, 'monopoly/MonopolyResponsive.css'));
    expect(mpCss).toContain('grid-template-columns: minmax(168px, 24vw) minmax(0, 1fr) minmax(182px, 26vw)');
    expect(mpCss).toMatch(/\.mp-board-stage\s*\{[^}]*grid-column:\s*2;/);
    expect(mpCss).toMatch(/\.mp-hud-column\s*\{[^}]*grid-column:\s*1;/);
    expect(mpCss).toMatch(/\.mp-action-dock\s*\{[^}]*grid-column:\s*3;/);

    const ldBase = readText(path.join(COMPONENTS_ROOT, 'ludo/LudoGameOverlay.css'));
    const ldResp = readText(path.join(COMPONENTS_ROOT, 'ludo/ludoResponsive.css'));
    expect(ldBase).toContain('container-type: size;');
    expect(ldBase).toContain('720px');
    expect(ldBase).toMatch(/\.ld-orb-btn,\s*\.ld-speed-btn\s*\{[^}]*min-height:\s*44px;/);
    expect(ldResp).toMatch(/\.ld-board-stage\s*\{[^}]*grid-column:\s*2;/);
    expect(ldResp).toMatch(/\.ld-players-strip\s*\{[^}]*grid-column:\s*1;/);
    expect(ldResp).toMatch(/\.ld-dock\s*\{[^}]*grid-column:\s*3;/);

    const bmBase = readText(path.join(COMPONENTS_ROOT, 'bomber/BomberGameOverlay.css'));
    const bmResp = readText(path.join(COMPONENTS_ROOT, 'bomber/bomberResponsive.css'));
    expect(bmBase).toContain('aspect-ratio: 15 / 11;');
    expect(bmBase).toMatch(/\.bm-orb-btn,\s*\.bm-red-bomb-btn\s*\{[^}]*min-height:\s*44px;/);
    expect(bmResp).toContain('display: contents;');
    expect(bmResp).toMatch(/\.bm-arena-wrap\s*\{[^}]*grid-column:\s*2;/);
    expect(bmResp).toMatch(/\.bm-dpad\s*\{[^}]*grid-column:\s*1;/);
    expect(bmResp).toMatch(/\.bm-action-pad\s*\{[^}]*grid-column:\s*3;/);
  });

  it('provides widescreen Gunny cockpit, legible UNO/Kittens card tables, and zero-scroll Bau Cua tabletop', () => {
    const gnResp = readText(path.join(COMPONENTS_ROOT, 'gunny/gunnyResponsive.css'));
    expect(gnResp).toMatch(/\.gunny-cockpit\s*\{[^}]*grid-template-columns:\s*auto minmax\(0, 1fr\) auto auto;/);
    expect(gnResp).toMatch(/\.gunny-thumb-row\s*\{[^}]*display:\s*contents;/);
    expect(gnResp).toMatch(/\.gunny-boss-bar\s*\{/);
    expect(gnResp).not.toContain('.gunny-boss-bar-card');

    const unoResp = readText(path.join(COMPONENTS_ROOT, 'uno/unoResponsive.css'));
    expect(unoResp).toMatch(/\.uno-center-arena\s*\{[^}]*grid-column:\s*2;/);
    expect(unoResp).toMatch(/\.uno-center-arena\s*\{[^}]*overflow-y:\s*auto;/);
    expect(unoResp).toMatch(/\.uno-player-dock\s*\{[^}]*display:\s*contents;/);
    expect(unoResp).toMatch(/\.uno-hand-scroller\s*\{[^}]*padding:\s*18px 14px 5px;/);
    expect(unoResp).toMatch(/\.uno-card--md\s*\{[^}]*width:\s*74px;/);
    expect(unoResp).toMatch(/\.uno-card--md\s*\{[^}]*width:\s*90px;/);

    const ekCards = readText(path.join(COMPONENTS_ROOT, 'kittens/kittensCardsModals.css'));
    const ekResp = readText(path.join(COMPONENTS_ROOT, 'kittens/kittensResponsive.css'));
    expect(ekCards).toMatch(/\.ek-card-badge\s*\{[^}]*font-size:\s*9px;/);
    expect(ekCards).toMatch(/\.ek-card-title\s*\{[^}]*font-size:\s*9\.5px;/);
    expect(ekResp).toMatch(/\.ek-center-arena\s*\{[^}]*grid-column:\s*2;/);
    expect(ekResp).toMatch(/\.ek-center-arena\s*\{[^}]*overflow-y:\s*auto;/);
    expect(ekResp).toMatch(/\.ek-center-arena\s*\{[^}]*justify-content:\s*safe center;/);
    expect(ekResp).toMatch(/\.ek-player-dock\s*\{[^}]*display:\s*contents;/);
    expect(ekResp).toMatch(/\.ek-hand-scroller\s*\{[^}]*padding:\s*18px 14px 5px;/);
    expect(ekResp).toMatch(/\.ek-card--md\s*\{[^}]*width:\s*80px;/);

    const bcBase = readText(path.join(COMPONENTS_ROOT, 'baucua/baucua.css'));
    const bcResp = readText(path.join(COMPONENTS_ROOT, 'baucua/baucuaResponsive.css'));
    expect(bcBase).toMatch(/\.bc-icon-btn\s*\{[^}]*min-height:\s*44px;/);
    expect(bcResp).toMatch(/\.bc-shell\s*\{[^}]*overflow:\s*hidden;/);
    expect(bcResp).toMatch(/\.bc-dice-stage\s*\{[^}]*grid-column:\s*1;/);
    expect(bcResp).toMatch(/\.bc-mat-grid\s*\{[^}]*grid-column:\s*2;/);
    expect(bcResp).toMatch(/\.bc-mat-grid\s*\{[^}]*grid-template-rows:\s*repeat\(2, minmax\(0, 1fr\)\);/);
    expect(bcResp).toContain('transform: scale(0.76);');
    expect(bcResp).toContain('transform: scale(1.28);');
  });

  it('enforces strict per-game file line-count caps across all 7 game folders', () => {
    const caps: Array<[string, number]> = [
      ['kittens', 800],
      ['uno', 850],
      ['bomber', 850],
      ['ludo', 850],
      ['baucua', 850],
      ['skygarden', 850],
      ['board', 850],
      ['monopoly', 1000],
      ['gunny', 1000],
    ];

    for (const [folder, maxLines] of caps) {
      const files = listFilesRecursive(path.join(COMPONENTS_ROOT, folder));
      expect(files.length).toBeGreaterThan(0);
      for (const absPath of files) {
        const lines = readText(absPath).split(/\r?\n/).length;
        const rel = path.relative(COMPONENTS_ROOT, absPath);
        expect(lines, `${rel} (${lines}L) exceeds cap ${maxLines}L`).toBeLessThanOrEqual(
          maxLines,
        );
      }
    }
  });
});
