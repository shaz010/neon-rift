/** Floating glass-print HUD, scoreboard, style drawer, and mode selector. */
import {
  ballOnLabel, pointsRemaining, redsOnTable,
} from './rules.js';
import { CLOTHS, CUES } from './constants.js';

const BANNER_MS = 2000;

export function createHud(api) {
  const $ = (id) => document.getElementById(id);
  let liveMatch = null;
  let bannerKey = '';
  let bannerShownAt = 0;
  let bannerDismissed = false;

  function paintBanner(match) {
    const banner = $('banner');
    const msg = (match && match.message) || '';
    if (msg && msg !== bannerKey) {
      bannerKey = msg;
      bannerShownAt = performance.now();
      bannerDismissed = false;
    }
    if (!msg) {
      bannerKey = '';
      bannerDismissed = false;
    }
    if (msg && !bannerDismissed && performance.now() - bannerShownAt >= BANNER_MS) {
      bannerDismissed = true;
      match.message = '';
    }
    const show = !!(match && match.message) && !bannerDismissed;
    banner.textContent = show ? match.message : '';
    banner.classList.toggle('show', show);
    banner.classList.toggle('foul', show && /FOUL/.test(match.message || ''));
  }

  function dismissBanner() {
    if (!liveMatch || !liveMatch.message) {
      const banner = $('banner');
      if (banner) {
        banner.classList.remove('show', 'foul');
        banner.textContent = '';
      }
      bannerDismissed = true;
      return;
    }
    bannerDismissed = true;
    liveMatch.message = '';
    const banner = $('banner');
    banner.classList.remove('show', 'foul');
    banner.textContent = '';
  }

  function setText(id, value) {
    const el = $(id);
    if (el) el.textContent = value;
  }

  function spinLabel(x, y) {
    const ax = Math.abs(x);
    const ay = Math.abs(y);
    if (ax < 0.08 && ay < 0.08) return 'STUN · X 0.00 Y 0.00';
    const h = x > 0.08 ? 'RIGHT' : x < -0.08 ? 'LEFT' : '';
    const v = y > 0.08 ? 'TOP' : y < -0.08 ? 'BACK' : '';
    return [v, h].filter(Boolean).join(' ') + ' · X ' + x.toFixed(2) + ' Y ' + y.toFixed(2);
  }

  function paintSpin(sx, sy) {
    const label = spinLabel(sx, sy);
    $('spinread').textContent = label;
    const popRead = $('spinpopread');
    if (popRead) popRead.textContent = label;
    const tip = $('tipdot') && $('tipdot').querySelector('i');
    if (tip) tip.style.transform = `translate(${sx * 10}px, ${-sy * 10}px)`;
    const pick = $('spinpickdot');
    const ball = $('spinball');
    if (pick && ball) {
      const r = ball.clientWidth * 0.42;
      pick.style.transform = `translate(${(sx / 0.72) * r}px, ${(-sy / 0.72) * r}px)`;
    }
  }

  function refresh(match, balls, play) {
    liveMatch = match;
    const playing = !!match.started;
    document.body.classList.toggle('playing', playing);
    document.body.classList.toggle('placing', !!match.placing);
    setText('score', String(match.score));
    setText('sbopp', String(match.oppScore));
    setText('sbframescore', match.framesP + '–' + match.framesO);
    setText('sbredsn', String(redsOnTable(balls)));
    setText('sbptsn', String(pointsRemaining(balls)));
    setText('breakscore', String(match.breakScore));
    $('sbbreak').classList.toggle('show', match.breakScore > 0);
    const on = ballOnLabel(match, balls);
    setText('ballpilltxt', on === 'RED' ? 'RED 1' : on);
    $('ballpill').classList.toggle('any', on === 'COLOUR');
    const rival = match.mode === 'cpu' ? 'CPU' : match.mode === 'pass' ? 'P2' : 'HI';
    setText('sbrivalname', rival);
    $('sbplayer').classList.toggle('on', match.turn === 'PLAYER');
    $('sbrival').classList.toggle('on', match.turn === 'OPP');
    paintBanner(match);
    const place = $('placepill');
    place.classList.toggle('show', !!match.placing);
    place.textContent = match.placing ? 'MOVE IN D · TAP PLACE' : '';
    $('moved').classList.toggle('show', playing && !match.placing && !play.busy());
    $('cuebtn').classList.toggle('on', play.camMode === 'CUE');
    $('topbtn').classList.toggle('on', play.camMode === 'TOP');
    $('finebtn').classList.toggle('on', !!play.fine);
    const fineWheel = $('finewheel');
    if (fineWheel) fineWheel.classList.toggle('off', !!match.placing || !!play.busy() || play.camMode === 'TOP');
    const cueHud = $('cue');
    if (cueHud) cueHud.classList.toggle('off', !!match.placing || !!play.busy());
    const pct = Math.round((play.power || 0) * 100);
    $('cuefill').style.height = pct + '%';
    $('cuepct').textContent = (play.charging ? 'POWER ' : 'TOUCH ') + pct + '%';
    const travel = Math.max(1, $('cuetrack').clientHeight - 28);
    $('cuebutt').style.top = (4 + (play.power || 0) * (travel - 24)) + 'px';
    paintSpin(play.spinX || 0, play.spinY || 0);
    setText('mkframe', match.framesP + ' – ' + match.framesO);
    setText('mkbreak', match.breakScore + ' / ' + match.highBreak);
    setText('mkreds', String(redsOnTable(balls)));
    setText('mkpts', String(pointsRemaining(balls)));
    setText('mkball', on);
    setText('mkturn', match.turn === 'PLAYER' ? 'PLAYER' : (match.mode === 'cpu' ? 'CPU' : 'P2'));
    const log = $('markslog');
    log.innerHTML = match.log.map((line) => '<li>' + line + '</li>').join('');
    $('musicbtn').classList.toggle('on', api.musicOn());
  }

  function isolate(el) {
    if (!el) return;
    const stop = (e) => {
      e.stopPropagation();
    };
    el.addEventListener('pointerdown', stop);
    el.addEventListener('pointermove', stop);
    el.addEventListener('pointerup', stop);
    el.addEventListener('pointercancel', stop);
    el.addEventListener('touchstart', stop, { passive: false });
    el.addEventListener('touchmove', stop, { passive: false });
    el.addEventListener('touchend', stop);
  }

  function bindPickerDrag(el, fromEvent) {
    if (!el) return;
    let dragging = false;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      dragging = true;
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
      fromEvent(e);
    });
    el.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      e.preventDefault();
      e.stopPropagation();
      fromEvent(e);
    });
    const end = (e) => {
      if (!dragging) return;
      dragging = false;
      e.stopPropagation();
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  function bind() {
    $('playbtn').addEventListener('click', () => api.play());
    document.querySelectorAll('#modeset button').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#modeset button').forEach((b) => b.classList.toggle('on', b === btn));
        api.setMode(btn.dataset.mode);
      });
    });
    document.querySelectorAll('#diffset button').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#diffset button').forEach((b) => b.classList.toggle('on', b === btn));
        api.setDifficulty(btn.dataset.diff);
      });
    });
    $('menubtn').addEventListener('click', () => $('menupop').classList.add('show'));
    $('menupop').addEventListener('click', (e) => {
      if (e.target === $('menupop')) $('menupop').classList.remove('show');
    });
    $('modes').addEventListener('click', () => {
      $('menupop').classList.remove('show');
      $('modepop').classList.add('show');
    });
    $('stylebtn').addEventListener('click', () => {
      $('menupop').classList.remove('show');
      $('stylepop').classList.add('show');
    });
    $('startstyle').addEventListener('click', () => $('stylepop').classList.add('show'));
    $('menumarks').addEventListener('click', () => {
      $('menupop').classList.remove('show');
      $('markspop').classList.add('show');
    });
    $('marksbtn').addEventListener('click', () => $('markspop').classList.add('show'));
    $('marksclose').addEventListener('click', () => $('markspop').classList.remove('show'));
    $('modepop').addEventListener('click', (e) => {
      if (e.target === $('modepop')) $('modepop').classList.remove('show');
    });
    $('stylepop').addEventListener('click', (e) => {
      if (e.target === $('stylepop')) $('stylepop').classList.remove('show');
    });
    document.querySelectorAll('#modecard button').forEach((btn) => {
      btn.addEventListener('click', () => {
        api.setMode(btn.dataset.mode);
        api.play();
        $('modepop').classList.remove('show');
      });
    });
    document.querySelectorAll('#stylecard [data-cloth]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#stylecard [data-cloth]').forEach((b) => b.classList.toggle('on', b === btn));
        api.setCloth(btn.dataset.cloth);
      });
    });
    document.querySelectorAll('#stylecard [data-cue]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#stylecard [data-cue]').forEach((b) => b.classList.toggle('on', b === btn));
        api.setCue(btn.dataset.cue);
      });
    });
    $('cuebtn').addEventListener('click', () => api.setCam('CUE'));
    $('topbtn').addEventListener('click', () => api.setCam('TOP'));
    $('finebtn').addEventListener('click', () => api.toggleFine());
    $('moved').addEventListener('click', () => api.moveInD());
    $('placepill').addEventListener('click', () => api.confirmPlace());
    const zoomTap = (el, scale) => {
      isolate(el);
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
      });
      el.addEventListener('pointerup', (e) => {
        e.preventDefault();
        e.stopPropagation();
        api.zoom(scale);
      });
    };
    zoomTap($('zoomin'), 0.86);
    zoomTap($('zoomout'), 1.16);
    isolate($('zoompill'));
    isolate($('spinbar'));
    isolate($('spinbtn'));
    isolate($('tipdot'));
    $('musicbtn').addEventListener('click', () => api.toggleMusic());
    $('spinbtn').addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
    $('spinbtn').addEventListener('pointerup', (e) => {
      e.preventDefault();
      e.stopPropagation();
      api.toggleSpinGrid();
    });
    const spinFromPad = (el, e) => {
      const r = el.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * 2 - 1;
      const y = -(((e.clientY - r.top) / r.height) * 2 - 1);
      api.setSpin(x * 0.72, y * 0.72);
    };
    const tip = $('tipdot');
    let tipDragged = false;
    let lastTipTap = 0;
    tip.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      tipDragged = false;
      try { tip.setPointerCapture(e.pointerId); } catch (_) {}
      spinFromPad(tip, e);
    });
    tip.addEventListener('pointermove', (e) => {
      if (!e.buttons && e.pointerType !== 'touch') return;
      tipDragged = true;
      spinFromPad(tip, e);
    });
    tip.addEventListener('pointerup', (e) => {
      e.stopPropagation();
      const now = performance.now();
      if (!tipDragged && now - lastTipTap < 340) api.setSpin(0, 0);
      lastTipTap = now;
    });
    const picker = $('spinball');
    bindPickerDrag(picker, (e) => spinFromPad(picker, e));
    isolate($('spinpop'));
    isolate($('spincard'));
    $('spincenter').addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
    $('spincenter').addEventListener('pointerup', (e) => {
      e.preventDefault();
      e.stopPropagation();
      api.setSpin(0, 0);
    });
    $('spinclose').addEventListener('pointerup', (e) => {
      e.preventDefault();
      e.stopPropagation();
      api.closeSpinGrid();
    });
    $('spinpop').addEventListener('pointerup', (e) => {
      if (e.target === $('spinpop')) api.closeSpinGrid();
    });
    const aimingTarget = (node) => {
      if (!node || !node.closest) return false;
      return node.id === 'c'
        || !!node.closest('#cue')
        || !!node.closest('#finewheel')
        || !!node.closest('#spinbar')
        || !!node.closest('#zoompill');
    };
    const onAimPointer = (e) => {
      if (!document.body.classList.contains('playing')) return;
      if (!aimingTarget(e.target)) return;
      dismissBanner();
    };
    document.addEventListener('pointerdown', onAimPointer, true);
    document.addEventListener('touchstart', onAimPointer, { capture: true, passive: true });
  }

  function setSpinOpen(on) {
    const pop = $('spinpop');
    if (pop) pop.classList.toggle('show', !!on);
  }

  bind();
  return { refresh, setSpinOpen, paintSpin, dismissBanner, cloths: CLOTHS, cues: CUES };
}
