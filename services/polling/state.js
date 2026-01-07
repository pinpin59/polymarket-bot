// Multi-channel support: Map<channelId, { channel, wallet, isInitialized, seenHashes: Set }>
const channelStates = new Map();

// Legacy global state (deprecated)
let isPolling = false;
let pollTimeout = null;
let activeChannel = null;
let currentWallet = null;

// Channel management
function getChannelState(channelId) {
  return channelStates.get(String(channelId));
}

function getAllChannels() {
  return Array.from(channelStates.values());
}

function startChannelPolling(channel, wallet) {
  const channelId = String(channel.id);
  channelStates.set(channelId, {
    channel,
    wallet,
    isInitialized: false,
    seenHashes: new Set(),
  });
}

function stopChannelPolling(channelId) {
  channelStates.delete(String(channelId));
}

function isChannelPolling(channelId) {
  return channelStates.has(String(channelId));
}

function getChannelWallet(channelId) {
  const state = channelStates.get(String(channelId));
  return state ? state.wallet : null;
}

function isChannelInitialized(channelId) {
  const state = channelStates.get(String(channelId));
  return state ? state.isInitialized : false;
}

function setChannelInitialized(channelId, value) {
  const state = channelStates.get(String(channelId));
  if (state) {
    state.isInitialized = value;
  }
}

function hasChannelSeenHash(channelId, hash) {
  const state = channelStates.get(String(channelId));
  return state ? state.seenHashes.has(hash) : false;
}

function addChannelSeenHash(channelId, hash) {
  const state = channelStates.get(String(channelId));
  if (state) {
    state.seenHashes.add(hash);
  }
}

// Legacy functions for backward compatibility
function getPollingState() {
  return {
    isPolling: channelStates.size > 0,
    activeChannels: channelStates.size,
  };
}

function setPollingState(state) {
  // Deprecated
}

function clearPollTimeout() {
  if (pollTimeout) {
    clearTimeout(pollTimeout);
    pollTimeout = null;
  }
}

function setPollTimeout(timeout) {
  pollTimeout = timeout;
}

function getActiveChannel() {
  return activeChannel;
}

function setActiveChannel(channel) {
  activeChannel = channel;
}

function getCurrentWallet() {
  return currentWallet;
}

function setCurrentWallet(wallet) {
  currentWallet = wallet;
}

function getIsPolling() {
  return channelStates.size > 0;
}

function setIsPolling(value) {
  isPolling = value;
}

function getIsInitialized() {
  return false;
}

function setIsInitialized(value) {
  // Deprecated
}

function hasSeenHash(hash) {
  return false;
}

function addSeenHash(hash) {
  // Deprecated
}

function clearSeenHashes() {
  // Deprecated
}

module.exports = {
  // Multi-channel
  getChannelState,
  getAllChannels,
  startChannelPolling,
  stopChannelPolling,
  isChannelPolling,
  getChannelWallet,
  isChannelInitialized,
  setChannelInitialized,
  hasChannelSeenHash,
  addChannelSeenHash,
  // Legacy
  getPollingState,
  setPollingState,
  clearPollTimeout,
  setPollTimeout,
  getActiveChannel,
  setActiveChannel,
  getCurrentWallet,
  setCurrentWallet,
  getIsPolling,
  setIsPolling,
  getIsInitialized,
  setIsInitialized,
  hasSeenHash,
  addSeenHash,
  clearSeenHashes,
};
