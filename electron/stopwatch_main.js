// electron/stopwatch_main.js
'use strict';

// Main-process stopwatch state, timing and transition rules.
// Window coordination and IPC registration remain with the main entrypoint.

const { performance } = require('node:perf_hooks');
const Log = require('./log');
const log = Log.get('stopwatch-main');

const CRONO_BROADCAST_MS = 1000;

function createController({ formatStopwatchMs, onStateChanged }) {
  const crono = {
    running: false,
    elapsed: 0,   // Accumulated milliseconds while paused/stopped.
    startTs: null, // Monotonic timestamp used to compute the running delta.
  };
  let cronoInterval = null;

  function getRunningElapsed() {
    return crono.elapsed + (Math.floor(performance.now()) - crono.startTs);
  }

  function getState() {
    const elapsedNow = crono.running
      ? getRunningElapsed()
      : crono.elapsed;

    return {
      elapsed: elapsedNow,
      running: !!crono.running,
      display: formatStopwatchMs(elapsedNow),
    };
  }

  function clearBroadcastInterval() {
    if (cronoInterval) {
      clearInterval(cronoInterval);
      cronoInterval = null;
    }
  }

  function stopIntervalIfIdle() {
    if (!crono.running) {
      clearBroadcastInterval();
    }
  }

  // Broadcast periodically only while the stopwatch is running.
  function ensureInterval() {
    if (cronoInterval) return;
    cronoInterval = setInterval(() => {
      if (!crono.running) {
        stopIntervalIfIdle();
        return;
      }
      try {
        onStateChanged();
      } catch (error) {
        log.error('Periodic stopwatch state notification failed:', error);
        throw error;
      }
    }, CRONO_BROADCAST_MS);
  }

  function start() {
    if (!crono.running) {
      crono.running = true;
      crono.startTs = Math.floor(performance.now());
      ensureInterval();
      onStateChanged();
    }
  }

  function transitionToStopped(elapsed) {
    crono.elapsed = elapsed;
    crono.startTs = null;
    crono.running = false;
    onStateChanged();
    stopIntervalIfIdle();
  }

  function stop() {
    if (crono.running) {
      transitionToStopped(getRunningElapsed());
    }
  }

  function toggle() {
    if (crono.running) stop(); else start();
  }

  function reset() {
    transitionToStopped(0);
  }

  // Manual elapsed changes are accepted only while stopped and rounded down to seconds.
  function setElapsed(ms) {
    if (crono.running) {
      log.warn(
        'crono-set-elapsed ignored: crono is running (ignored).'
      );
      return false;
    }

    const numericElapsedMs = Number(ms);
    if (!Number.isFinite(numericElapsedMs)) {
      log.warn(
        'crono-set-elapsed ignored: invalid elapsed value (ignored).'
      );
      return false;
    }

    const msRounded = Math.max(0, Math.floor(numericElapsedMs / 1000) * 1000);
    if (msRounded === 0) {
      reset();
      return true;
    }

    transitionToStopped(msRounded);
    return true;
  }

  return {
    getState,
    isRunning: () => crono.running,
    ensureInterval,
    start,
    stop,
    toggle,
    reset,
    setElapsed,
    clearBroadcastInterval,
  };
}

module.exports = { createController };

// =============================================================================
// End of electron/stopwatch_main.js
// =============================================================================
