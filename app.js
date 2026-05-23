// ============ 配置常量 ============
const NUM_TRACKS = 8;
const NUM_STEPS = 16;
const MIN_BPM = 50;
const MAX_BPM = 200;
const DEFAULT_BPM = 120;

const LOOKAHEAD = 0.1;
const SCHEDULE_INTERVAL = 25;

const INSTRUMENTS = [
  { value: 'sine', label: '🎵 正弦波', baseFreq: 440, duration: 0.5 },
  { value: 'square', label: '🟦 方波', baseFreq: 440, duration: 0.4 },
  { value: 'sawtooth', label: '📐 锯齿波', baseFreq: 440, duration: 0.5 },
  { value: 'kick', label: '🥁 底鼓', baseFreq: 150, duration: 0.5 },
  { value: 'snare', label: '🪘 军鼓', baseFreq: 200, duration: 0.3 },
  { value: 'hihat', label: '🎶 踩镲', baseFreq: 8000, duration: 0.1 },
  { value: 'clap', label: '👏 拍手', baseFreq: 1500, duration: 0.3 }
];

const SCALE = [
  { note: 'C4', freq: 261.63, label: 'C4 (Do)' },
  { note: 'D4', freq: 293.66, label: 'D4 (Re)' },
  { note: 'E4', freq: 329.63, label: 'E4 (Mi)' },
  { note: 'F4', freq: 349.23, label: 'F4 (Fa)' },
  { note: 'G4', freq: 392.00, label: 'G4 (Sol)' },
  { note: 'A4', freq: 440.00, label: 'A4 (La)' },
  { note: 'B4', freq: 493.88, label: 'B4 (Si)' },
  { note: 'C5', freq: 523.25, label: 'C5 (Do)' },
  { note: 'D5', freq: 587.33, label: 'D5 (Re)' },
  { note: 'E5', freq: 659.25, label: 'E5 (Mi)' },
  { note: 'F5', freq: 698.46, label: 'F5 (Fa)' },
  { note: 'G5', freq: 783.99, label: 'G5 (Sol)' }
];

const DEFAULT_PRESETS = {
  '默认节奏': {
    bpm: 120,
    tracks: [
      { instrument: 'kick', volume: 0.8, pitch: 0, pattern: [1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0] },
      { instrument: 'snare', volume: 0.7, pitch: 0, pattern: [0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,0] },
      { instrument: 'hihat', volume: 0.4, pitch: 0, pattern: [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1] },
      { instrument: 'sine', volume: 0.5, pitch: 3, pattern: [1,0,1,0,0,1,0,0,1,0,1,0,0,0,1,0] },
      { instrument: 'square', volume: 0.3, pitch: 5, pattern: [0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,0] },
      { instrument: 'sawtooth', volume: 0.3, pitch: 7, pattern: [1,0,0,1,0,0,1,0,0,1,0,0,1,0,0,1] },
      { instrument: 'clap', volume: 0.6, pitch: 0, pattern: [0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0] },
      { instrument: 'sine', volume: 0.4, pitch: 10, pattern: [0,0,1,0,0,0,1,0,0,0,1,0,0,0,0,1] }
    ]
  },
  '电子舞曲': {
    bpm: 128,
    tracks: [
      { instrument: 'kick', volume: 0.9, pitch: 0, pattern: [1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0] },
      { instrument: 'snare', volume: 0.8, pitch: 0, pattern: [0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,0] },
      { instrument: 'hihat', volume: 0.5, pitch: 0, pattern: [1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0] },
      { instrument: 'sawtooth', volume: 0.4, pitch: 2, pattern: [1,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0] },
      { instrument: 'square', volume: 0.3, pitch: 5, pattern: [0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0] },
      { instrument: 'sine', volume: 0.5, pitch: 7, pattern: [1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0] },
      { instrument: 'clap', volume: 0.7, pitch: 0, pattern: [0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,0] },
      { instrument: 'kick', volume: 0.6, pitch: 0, pattern: [0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,1] }
    ]
  }
};

// ============ 状态 ============
let audioContext = null;
let isPlaying = false;
let currentStep = -1;
let scheduledStep = -1;
let bpm = DEFAULT_BPM;
let schedulerTimeoutId = null;
let nextStepTime = 0;
let uiUpdateTimeoutId = null;

let tracks = [];
const bufferCache = new Map();

// ============ Web Audio 引擎 - Buffer 渲染 ============
function initAudio() {
  if (!audioContext) {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioContext.state === 'suspended') {
    audioContext.resume();
  }
  if (bufferCache.size === 0) {
    renderAllBuffers();
  }
}

function renderToneBuffer(type, freq, duration) {
  const sampleRate = audioContext.sampleRate;
  const length = Math.ceil(sampleRate * duration);
  const buffer = audioContext.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  const osc = audioContext.createOscillator();
  const gain = audioContext.createGain();
  const offlineCtx = new OfflineAudioContext(1, length, sampleRate);

  const offlineOsc = offlineCtx.createOscillator();
  const offlineGain = offlineCtx.createGain();

  offlineOsc.type = type;
  offlineOsc.frequency.setValueAtTime(freq, 0);

  offlineGain.gain.setValueAtTime(0, 0);
  offlineGain.gain.linearRampToValueAtTime(1, 0.005);
  offlineGain.gain.exponentialRampToValueAtTime(0.001, duration);

  offlineOsc.connect(offlineGain);
  offlineGain.connect(offlineCtx.destination);

  offlineOsc.start(0);
  offlineOsc.stop(duration);

  return offlineCtx.startRendering();
}

function renderKickBuffer() {
  const sampleRate = audioContext.sampleRate;
  const duration = 0.5;
  const length = Math.ceil(sampleRate * duration);
  const offlineCtx = new OfflineAudioContext(1, length, sampleRate);

  const osc = offlineCtx.createOscillator();
  const gain = offlineCtx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(150, 0);
  osc.frequency.exponentialRampToValueAtTime(0.01, duration);

  gain.gain.setValueAtTime(0, 0);
  gain.gain.linearRampToValueAtTime(1, 0.005);
  gain.gain.exponentialRampToValueAtTime(0.001, duration);

  osc.connect(gain);
  gain.connect(offlineCtx.destination);

  osc.start(0);
  osc.stop(duration);

  return offlineCtx.startRendering();
}

function renderSnareBuffer() {
  const sampleRate = audioContext.sampleRate;
  const duration = 0.3;
  const length = Math.ceil(sampleRate * duration);
  const offlineCtx = new OfflineAudioContext(1, length, sampleRate);

  const noiseBuffer = offlineCtx.createBuffer(1, length, sampleRate);
  const noiseData = noiseBuffer.getChannelData(0);
  for (let i = 0; i < noiseData.length; i++) {
    noiseData[i] = Math.random() * 2 - 1;
  }

  const noise = offlineCtx.createBufferSource();
  noise.buffer = noiseBuffer;

  const noiseGain = offlineCtx.createGain();
  const noiseFilter = offlineCtx.createBiquadFilter();
  noiseFilter.type = 'highpass';
  noiseFilter.frequency.value = 1000;

  noiseGain.gain.setValueAtTime(0, 0);
  noiseGain.gain.linearRampToValueAtTime(0.6, 0.005);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, 0.2);

  noise.connect(noiseFilter);
  noiseFilter.connect(noiseGain);
  noiseGain.connect(offlineCtx.destination);

  const osc = offlineCtx.createOscillator();
  const oscGain = offlineCtx.createGain();

  osc.type = 'triangle';
  osc.frequency.setValueAtTime(250, 0);
  osc.frequency.exponentialRampToValueAtTime(100, 0.1);

  oscGain.gain.setValueAtTime(0, 0);
  oscGain.gain.linearRampToValueAtTime(0.5, 0.005);
  oscGain.gain.exponentialRampToValueAtTime(0.001, 0.1);

  osc.connect(oscGain);
  oscGain.connect(offlineCtx.destination);

  noise.start(0);
  osc.start(0);
  noise.stop(duration);
  osc.stop(0.12);

  return offlineCtx.startRendering();
}

function renderHiHatBuffer() {
  const sampleRate = audioContext.sampleRate;
  const duration = 0.1;
  const length = Math.ceil(sampleRate * duration);
  const offlineCtx = new OfflineAudioContext(1, length, sampleRate);

  const noiseBuffer = offlineCtx.createBuffer(1, length, sampleRate);
  const noiseData = noiseBuffer.getChannelData(0);
  for (let i = 0; i < noiseData.length; i++) {
    noiseData[i] = Math.random() * 2 - 1;
  }

  const noise = offlineCtx.createBufferSource();
  noise.buffer = noiseBuffer;

  const gain = offlineCtx.createGain();
  const filter = offlineCtx.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = 7000;

  gain.gain.setValueAtTime(0, 0);
  gain.gain.linearRampToValueAtTime(0.5, 0.001);
  gain.gain.exponentialRampToValueAtTime(0.001, duration);

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(offlineCtx.destination);

  noise.start(0);
  noise.stop(duration);

  return offlineCtx.startRendering();
}

function renderClapBuffer() {
  const sampleRate = audioContext.sampleRate;
  const duration = 0.3;
  const length = Math.ceil(sampleRate * duration);
  const offlineCtx = new OfflineAudioContext(1, length, sampleRate);

  const noiseBuffer = offlineCtx.createBuffer(1, length, sampleRate);
  const noiseData = noiseBuffer.getChannelData(0);
  for (let i = 0; i < noiseData.length; i++) {
    noiseData[i] = Math.random() * 2 - 1;
  }

  const noise = offlineCtx.createBufferSource();
  noise.buffer = noiseBuffer;

  const gain = offlineCtx.createGain();
  const filter = offlineCtx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 1500;
  filter.Q.value = 0.5;

  gain.gain.setValueAtTime(0, 0);
  gain.gain.linearRampToValueAtTime(0.7, 0.005);
  gain.gain.exponentialRampToValueAtTime(0.001, duration);

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(offlineCtx.destination);

  noise.start(0);
  noise.stop(duration);

  return offlineCtx.startRendering();
}

async function renderAllBuffers() {
  const instConfig = INSTRUMENTS.reduce((acc, inst) => {
    acc[inst.value] = inst;
    return acc;
  }, {});

  for (const pitch of SCALE) {
    for (const inst of ['sine', 'square', 'sawtooth']) {
      const config = instConfig[inst];
      const key = `${inst}_${pitch.note}`;
      try {
        const buffer = await renderToneBuffer(inst, pitch.freq, config.duration);
        bufferCache.set(key, buffer);
      } catch (e) {
        console.error(`Failed to render buffer for ${key}:`, e);
      }
    }
  }

  try {
    bufferCache.set('kick', await renderKickBuffer());
    bufferCache.set('snare', await renderSnareBuffer());
    bufferCache.set('hihat', await renderHiHatBuffer());
    bufferCache.set('clap', await renderClapBuffer());
  } catch (e) {
    console.error('Failed to render drum buffers:', e);
  }
}

function playCachedBuffer(instrument, pitchIndex, volume, time) {
  let bufferKey;
  let playbackRate = 1;

  if (['kick', 'snare', 'hihat', 'clap'].includes(instrument)) {
    bufferKey = instrument;
  } else {
    const pitch = SCALE[pitchIndex] || SCALE[0];
    bufferKey = `${instrument}_${pitch.note}`;
  }

  const buffer = bufferCache.get(bufferKey);
  if (!buffer) {
    console.warn(`Buffer not found for ${bufferKey}`);
    return;
  }

  const source = audioContext.createBufferSource();
  const gain = audioContext.createGain();

  source.buffer = buffer;
  source.playbackRate.value = playbackRate;

  gain.gain.setValueAtTime(0, time);
  gain.gain.linearRampToValueAtTime(volume, time + 0.001);
  gain.gain.exponentialRampToValueAtTime(0.001, time + buffer.duration);

  source.connect(gain);
  gain.connect(audioContext.destination);

  source.start(time);
  source.stop(time + buffer.duration + 0.02);
}

// ============ 音序器核心 - Lookahead 调度 ============
function initTracks() {
  tracks = [];
  for (let i = 0; i < NUM_TRACKS; i++) {
    tracks.push({
      instrument: INSTRUMENTS[i % INSTRUMENTS.length].value,
      volume: 0.6,
      pitch: i % SCALE.length,
      pattern: new Array(NUM_STEPS).fill(0)
    });
  }
}

function calculateStepTime() {
  return (60 / bpm) / 4;
}

function scheduleStep(step, time) {
  for (let trackIndex = 0; trackIndex < NUM_TRACKS; trackIndex++) {
    if (tracks[trackIndex].pattern[step] === 1) {
      playCachedBuffer(
        tracks[trackIndex].instrument,
        tracks[trackIndex].pitch,
        tracks[trackIndex].volume,
        time
      );
    }
  }
}

function scheduler() {
  if (!isPlaying) return;

  while (nextStepTime < audioContext.currentTime + LOOKAHEAD) {
    scheduledStep = (scheduledStep + 1) % NUM_STEPS;
    scheduleStep(scheduledStep, nextStepTime);
    nextStepTime += calculateStepTime();
  }

  schedulerTimeoutId = setTimeout(scheduler, SCHEDULE_INTERVAL);
}

function uiUpdater() {
  if (!isPlaying) return;

  const stepDuration = calculateStepTime();
  const elapsed = audioContext.currentTime - (nextStepTime - stepDuration * NUM_STEPS);
  const newStep = Math.floor(elapsed / stepDuration) % NUM_STEPS;

  if (newStep !== currentStep) {
    currentStep = newStep;
    updateUI();
  }

  uiUpdateTimeoutId = setTimeout(uiUpdater, SCHEDULE_INTERVAL);
}

function startPlaying() {
  initAudio();

  if (isPlaying) return;

  isPlaying = true;
  currentStep = -1;
  scheduledStep = -1;
  nextStepTime = audioContext.currentTime + 0.05;

  scheduler();
  uiUpdater();

  updateStatus('正在播放...');
  document.getElementById('play-btn').textContent = '⏸ 暂停';
}

function stopPlaying() {
  isPlaying = false;

  if (schedulerTimeoutId) {
    clearTimeout(schedulerTimeoutId);
    schedulerTimeoutId = null;
  }
  if (uiUpdateTimeoutId) {
    clearTimeout(uiUpdateTimeoutId);
    uiUpdateTimeoutId = null;
  }

  currentStep = -1;
  updateUI();
  updateStatus('已停止');
  document.getElementById('play-btn').textContent = '▶ 播放';
}

// ============ UI 渲染 ============
function renderStepsHeader() {
  const header = document.getElementById('steps-header');
  header.innerHTML = '';

  for (let i = 0; i < NUM_STEPS; i++) {
    const stepNum = document.createElement('div');
    stepNum.className = 'step-number';
    if (i % 4 === 0) stepNum.classList.add('beat');
    stepNum.textContent = i + 1;
    header.appendChild(stepNum);
  }
}

function renderTracks() {
  const container = document.getElementById('tracks');
  container.innerHTML = '';

  for (let trackIndex = 0; trackIndex < NUM_TRACKS; trackIndex++) {
    const trackEl = document.createElement('div');
    trackEl.className = 'track';
    trackEl.dataset.track = trackIndex;

    const controlsEl = document.createElement('div');
    controlsEl.className = 'track-controls';

    const indexEl = document.createElement('div');
    indexEl.className = 'track-index';
    indexEl.textContent = trackIndex + 1;
    controlsEl.appendChild(indexEl);

    const instrumentSelect = document.createElement('select');
    instrumentSelect.className = 'track-instrument';
    INSTRUMENTS.forEach(inst => {
      const option = document.createElement('option');
      option.value = inst.value;
      option.textContent = inst.label;
      if (tracks[trackIndex].instrument === inst.value) {
        option.selected = true;
      }
      instrumentSelect.appendChild(option);
    });
    instrumentSelect.addEventListener('change', (e) => {
      tracks[trackIndex].instrument = e.target.value;
    });
    controlsEl.appendChild(instrumentSelect);

    const volumeSlider = document.createElement('input');
    volumeSlider.type = 'range';
    volumeSlider.className = 'track-volume';
    volumeSlider.min = '0';
    volumeSlider.max = '1';
    volumeSlider.step = '0.05';
    volumeSlider.value = tracks[trackIndex].volume;
    volumeSlider.addEventListener('input', (e) => {
      tracks[trackIndex].volume = parseFloat(e.target.value);
    });
    controlsEl.appendChild(volumeSlider);

    const pitchSelect = document.createElement('select');
    pitchSelect.className = 'track-pitch';
    SCALE.forEach((pitch, idx) => {
      const option = document.createElement('option');
      option.value = idx;
      option.textContent = pitch.label;
      if (tracks[trackIndex].pitch === idx) {
        option.selected = true;
      }
      pitchSelect.appendChild(option);
    });
    pitchSelect.addEventListener('change', (e) => {
      tracks[trackIndex].pitch = parseInt(e.target.value);
    });
    controlsEl.appendChild(pitchSelect);

    trackEl.appendChild(controlsEl);

    const stepsEl = document.createElement('div');
    stepsEl.className = 'steps';

    for (let stepIndex = 0; stepIndex < NUM_STEPS; stepIndex++) {
      const cell = document.createElement('div');
      cell.className = 'cell';
      if (stepIndex % 4 === 0) cell.classList.add('beat');
      cell.dataset.track = trackIndex;
      cell.dataset.step = stepIndex;

      if (tracks[trackIndex].pattern[stepIndex] === 1) {
        cell.classList.add('active');
      }

      cell.addEventListener('click', () => {
        toggleCell(trackIndex, stepIndex);
      });

      stepsEl.appendChild(cell);
    }

    trackEl.appendChild(stepsEl);
    container.appendChild(trackEl);
  }
}

function updateUI() {
  const cells = document.querySelectorAll('.cell');
  cells.forEach(cell => {
    const step = parseInt(cell.dataset.step);
    if (step === currentStep) {
      cell.classList.add('current');
    } else {
      cell.classList.remove('current');
    }
  });
}

function updateStatus(text) {
  document.getElementById('status').textContent = text;
}

function toggleCell(trackIndex, stepIndex) {
  tracks[trackIndex].pattern[stepIndex] = 1 - tracks[trackIndex].pattern[stepIndex];

  const cell = document.querySelector(`.cell[data-track="${trackIndex}"][data-step="${stepIndex}"]`);
  if (cell) {
    cell.classList.toggle('active');
  }

  if (audioContext && tracks[trackIndex].pattern[stepIndex] === 1) {
    initAudio();
    playCachedBuffer(
      tracks[trackIndex].instrument,
      tracks[trackIndex].pitch,
      tracks[trackIndex].volume,
      audioContext.currentTime
    );
  }
}

function clearAll() {
  if (!confirm('确定要清空所有格子吗？')) return;

  for (let i = 0; i < NUM_TRACKS; i++) {
    tracks[i].pattern = new Array(NUM_STEPS).fill(0);
  }

  document.querySelectorAll('.cell.active').forEach(cell => {
    cell.classList.remove('active');
  });

  updateStatus('已清空');
}

// ============ 预设管理 - 带 try/catch ============
function loadPresets() {
  const stored = localStorage.getItem('sequencer_presets');
  if (!stored) {
    return { ...DEFAULT_PRESETS };
  }

  try {
    const parsed = JSON.parse(stored);
    return { ...DEFAULT_PRESETS, ...parsed };
  } catch (e) {
    console.error('预设数据解析失败:', e);
    localStorage.removeItem('sequencer_presets');
    alert('预设数据损坏，已重置');
    return { ...DEFAULT_PRESETS };
  }
}

function savePresets(presets) {
  const customPresets = {};
  Object.keys(presets).forEach(key => {
    if (!DEFAULT_PRESETS[key]) {
      customPresets[key] = presets[key];
    }
  });

  try {
    localStorage.setItem('sequencer_presets', JSON.stringify(customPresets));
  } catch (e) {
    console.error('保存预设失败:', e);
    alert('保存预设失败，请检查浏览器存储空间');
  }
}

function refreshPresetSelect() {
  const select = document.getElementById('preset-select');
  const presets = loadPresets();
  const currentValue = select.value;

  select.innerHTML = '';

  Object.keys(presets).forEach(name => {
    const option = document.createElement('option');
    option.value = name;
    option.textContent = name;
    if (DEFAULT_PRESETS[name]) {
      option.textContent += ' (默认)';
    }
    select.appendChild(option);
  });

  if (currentValue && presets[currentValue]) {
    select.value = currentValue;
  }
}

function saveCurrentPreset(name) {
  if (!name || name.trim() === '') {
    alert('请输入预设名称');
    return false;
  }

  const presets = loadPresets();
  presets[name] = {
    bpm: bpm,
    tracks: JSON.parse(JSON.stringify(tracks))
  };

  savePresets(presets);
  refreshPresetSelect();
  document.getElementById('preset-select').value = name;
  updateStatus(`已保存预设: ${name}`);
  return true;
}

function loadPreset(name) {
  const presets = loadPresets();
  const preset = presets[name];

  if (!preset) {
    alert('预设不存在');
    return;
  }

  bpm = preset.bpm;
  tracks = JSON.parse(JSON.stringify(preset.tracks));

  document.getElementById('bpm').value = bpm;
  document.getElementById('bpm-value').textContent = bpm;

  renderTracks();
  updateStatus(`已加载预设: ${name}`);
}

function deletePreset(name) {
  if (DEFAULT_PRESETS[name]) {
    alert('不能删除默认预设');
    return;
  }

  if (!confirm(`确定要删除预设 "${name}" 吗？`)) return;

  const presets = loadPresets();
  delete presets[name];
  savePresets(presets);
  refreshPresetSelect();
  updateStatus(`已删除预设: ${name}`);
}

// ============ 事件绑定 ============
function bindEvents() {
  document.getElementById('play-btn').addEventListener('click', () => {
    if (isPlaying) {
      stopPlaying();
      document.getElementById('play-btn').textContent = '▶ 播放';
      updateStatus('已暂停');
    } else {
      startPlaying();
    }
  });

  document.getElementById('stop-btn').addEventListener('click', stopPlaying);
  document.getElementById('clear-btn').addEventListener('click', clearAll);

  const bpmSlider = document.getElementById('bpm');
  const bpmValue = document.getElementById('bpm-value');
  bpmSlider.addEventListener('input', (e) => {
    bpm = parseInt(e.target.value);
    bpmValue.textContent = bpm;
  });

  document.getElementById('save-btn').addEventListener('click', () => {
    document.getElementById('save-modal').classList.remove('hidden');
    document.getElementById('preset-name').value = '';
    document.getElementById('preset-name').focus();
  });

  document.getElementById('save-cancel').addEventListener('click', () => {
    document.getElementById('save-modal').classList.add('hidden');
  });

  document.getElementById('save-confirm').addEventListener('click', () => {
    const name = document.getElementById('preset-name').value.trim();
    if (saveCurrentPreset(name)) {
      document.getElementById('save-modal').classList.add('hidden');
    }
  });

  document.getElementById('preset-name').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const name = e.target.value.trim();
      if (saveCurrentPreset(name)) {
        document.getElementById('save-modal').classList.add('hidden');
      }
    }
  });

  document.getElementById('load-btn').addEventListener('click', () => {
    const name = document.getElementById('preset-select').value;
    if (name) {
      loadPreset(name);
    }
  });

  document.getElementById('delete-btn').addEventListener('click', () => {
    const name = document.getElementById('preset-select').value;
    if (name) {
      deletePreset(name);
    }
  });

  document.getElementById('save-modal').addEventListener('click', (e) => {
    if (e.target.id === 'save-modal') {
      document.getElementById('save-modal').classList.add('hidden');
    }
  });
}

// ============ 初始化 ============
function init() {
  initTracks();
  renderStepsHeader();
  renderTracks();
  bindEvents();
  refreshPresetSelect();

  const firstPreset = Object.keys(DEFAULT_PRESETS)[0];
  if (firstPreset) {
    loadPreset(firstPreset);
    refreshPresetSelect();
  }

  updateStatus('就绪 - 点击播放开始');
}

document.addEventListener('DOMContentLoaded', init);
