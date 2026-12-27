/** Floating glass-print HUD, scoreboard, style drawer, and mode selector. */
import {
  ballOnLabel, pointsRemaining, redsOnTable,
} from './rules.js';
import { CLOTHS, CUES } from './constants.js';

export function createHud(api) {
  const $ = (id) => document.getElementById(id);

  function setText(id, value) {
    const el = $(id);
    if (el) el.textContent = value;
  }

  function refresh(match, balls, play) {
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
    const banner = $('banner');
    banner.textContent = match.message || '';
    banner.classList.toggle('show', !!match.message);
    banner.classList.toggle('foul', /FOUL/.test(match.message || ''));
    const place = $('placepill');
    place.classList.toggle('show', !!match.placing);
    place.textContent = match.placing ? 'MOVE IN D · TAP PLACE' : '';
    $('moved').classList.toggle('show', playing && !match.placing && !play.busy());
    $('cuebtn').classList.toggle('on', play.camMode === 'CUE');
    $('topbtn').classList.toggle('on', play.camMode === 'TOP');
    $('finebtn').classList.toggle('on', !!play.fine);
    const fineWheel = $('finewheel');
    if (fineWheel) fineWheel.classList.toggle('off', !!match.placing || !!play.busy() || play.camMode === 'TOP');
    const pct = Math.round((play.power || 0) * 100);
    $('cuefill').style.height = pct + '%';
    $('cuepct').textContent = (play.charging ? 'POWER ' : 'TOUCH ') + pct + '%';
    const travel = Math.max(1, $('cuetrack').clientHeight - 28);
    $('cuebutt').style.top = (4 + (play.power || 0) * (travel - 24)) + 'px';
    const sx = play.spinX || 0;
    const sy = play.spinY || 0;
    $('spinread').textContent = spinLabel(sx, sy);
    $('tipdot').querySelector('i').style.transform = `translate(${sx * 10}px, ${-sy * 10}px)`;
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

  function spinLabel(x, y) {
    const ax = Math.abs(x);
    const ay = Math.abs(y);
    if (ax < 0.08 && ay < 0.08) return 'STUN · X 0.00 Y 0.00';
    const h = x > 0.08 ? 'RIGHT' : x < -0.08 ? 'LEFT' : '';
    const v = y > 0.08 ? 'TOP' : y < -0.08 ? 'BACK' : '';
    return [v, h].filter(Boolean).join(' ') + ' · X ' + x.toFixed(2) + ' Y ' + y.toFixed(2);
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
    $('zoomin').addEventListener('click', () => api.zoom(0.86));
    $('zoomout').addEventListener('click', () => api.zoom(1.16));
    $('musicbtn').addEventListener('click', () => api.toggleMusic());
    $('spinbtn').addEventListener('click', () => api.toggleSpinGrid());
    const tip = $('tipdot');
    const setSpinFromEvent = (e) => {
      const r = tip.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * 2 - 1;
      const y = -(((e.clientY - r.top) / r.height) * 2 - 1);
      api.setSpin(x * 0.72, y * 0.72);
    };
    tip.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      tip.setPointerCapture(e.pointerId);
      setSpinFromEvent(e);
    });
    tip.addEventListener('pointermove', (e) => {
      if (e.buttons) setSpinFromEvent(e);
    });
  }

  bind();
  return { refresh, cloths: CLOTHS, cues: CUES };
}
