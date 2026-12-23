import React, { Component } from 'react';
import { execFile } from 'child_process';

import styles from './Home.css';

const READ_SPOTIFY = `
tell application "Spotify"
  if it is not running then
    return "NOT_RUNNING"
  end if
  set playbackState to player state as string
  if playbackState is "stopped" then
    return "STOPPED"
  end if
  set trackName to name of current track
  set artistName to artist of current track
  set artworkUrl to artwork url of current track
  set trackDuration to duration of current track
  set currentPosition to player position
  set currentVolume to sound volume
  set isShuffling to shuffling
  set isRepeating to repeating

  return trackName & "|||" & artistName & "|||" & artworkUrl & "|||" & (trackDuration as string) & "|||" & (currentPosition as string) & "|||" & playbackState & "|||" & (currentVolume as string) & "|||" & (isShuffling as string) & "|||" & (isRepeating as string)
end tell
`;

const readSpotify = callback => {
  execFile('osascript', ['-e', READ_SPOTIFY], (error, stdout) => {
    if (error) {
      callback(error);
      return;
    }

    const raw = stdout.trim();
    if (raw === 'NOT_RUNNING') {
      callback(null, { status: 'not_running' });
      return;
    }
    if (raw === 'STOPPED') {
      callback(null, { status: 'stopped' });
      return;
    }

    const parts = raw.split('|||');

    if (parts.length !== 9) {
      callback(new Error('Could not read Spotify playback information'));
      return;
    }

    callback(null, {
      status: 'ok',
      name: parts[0],
      artist: parts[1],
      artworkUrl: parts[2],
      duration: Number(parts[3]) / 1000,
      position: Number(parts[4]),
      playbackState: parts[5],
      volume: Number(parts[6]),
      shuffling: parts[7] === 'true',
      repeating: parts[8] === 'true'
    });
  });
};

const runSpotifyCommand = (command, callback) => {
  execFile(
    'osascript',
    ['-e', `tell application "Spotify" to ${command}`],
    callback
  );
};

const seekSpotify = (position, callback) => {
  runSpotifyCommand(`set player position to ${Number(position)}`, callback);
};

const formatTime = seconds => {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';

  const totalSeconds = Math.floor(seconds);
  const minutes = Math.floor(totalSeconds / 60);
  const remaining = totalSeconds % 60;

  return `${minutes}:${String(remaining).padStart(2, '0')}`;
};

const formatPreciseTime = seconds => {
  if (!Number.isFinite(seconds)) return '0:00.0';

  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;

  return `${minutes}:${remaining.toFixed(1).padStart(4, '0')}`;
};

export default class Home extends Component {
  constructor(props) {
    super(props);

    this.state = {
      connected: false,
      trackName: '',
      artist: '',
      artworkUrl: '',
      duration: 0,
      position: 0,
      playbackState: 'stopped',
      volume: 50,
      shuffling: false,
      repeating: false,
      start: null,
      end: null,
      loopEnabled: false,
      error: ''
    };

    this.polling = false;
    this.seeking = false;
    this.loopTimer = null;

    this.pollSpotify = this.pollSpotify.bind(this);
    this.setStart = this.setStart.bind(this);
    this.setEnd = this.setEnd.bind(this);
    this.togglePlayPause = this.togglePlayPause.bind(this);
    this.handlePrevious = this.handlePrevious.bind(this);
    this.handleNext = this.handleNext.bind(this);
    this.toggleShuffle = this.toggleShuffle.bind(this);
    this.toggleRepeat = this.toggleRepeat.bind(this);
    this.handleVolumeChange = this.handleVolumeChange.bind(this);
    this.handleSeekClick = this.handleSeekClick.bind(this);
    this.toggleLoop = this.toggleLoop.bind(this);
    this.clearLoop = this.clearLoop.bind(this);
  }

  componentDidMount() {
    this.pollSpotify();
    this.loopTimer = setInterval(this.pollSpotify, 400);
  }

  componentWillUnmount() {
    if (this.loopTimer) {
      clearInterval(this.loopTimer);
    }
  }

  pollSpotify() {
    if (this.polling || this.seeking) return;

    this.polling = true;

    readSpotify((error, data) => {
      this.polling = false;

      if (error) {
        this.setState({
          connected: false,
          error: 'Grant macOS Automation permission for Spotify in System Settings.'
        });
        return;
      }

      if (data.status === 'not_running' || data.status === 'stopped') {
        this.setState({
          connected: data.status === 'stopped',
          trackName: '',
          artist: '',
          artworkUrl: '',
          duration: 0,
          position: 0,
          playbackState: 'stopped',
          error: ''
        });
        return;
      }

      const trackKey = `${data.name}|||${data.artist}`;
      const previousKey = this.trackKey;

      if (previousKey && previousKey !== trackKey) {
        this.trackKey = trackKey;

        this.setState({
          trackName: data.name,
          artist: data.artist,
          artworkUrl: data.artworkUrl,
          duration: data.duration,
          position: data.position,
          playbackState: data.playbackState,
          volume: data.volume,
          shuffling: data.shuffling,
          repeating: data.repeating,
          connected: true,
          start: null,
          end: null,
          loopEnabled: false,
          error: ''
        });

        return;
      }

      this.trackKey = trackKey;

      this.setState(
        {
          trackName: data.name,
          artist: data.artist,
          artworkUrl: data.artworkUrl,
          duration: data.duration,
          position: data.position,
          playbackState: data.playbackState,
          volume: data.volume,
          shuffling: data.shuffling,
          repeating: data.repeating,
          connected: true,
          error: ''
        },
        () => {
          this.checkLoop();
        }
      );
    });
  }

  checkLoop() {
    const { loopEnabled, start, end, position, playbackState } = this.state;

    if (
      !loopEnabled ||
      start === null ||
      end === null ||
      playbackState !== 'playing' ||
      position < end - 0.2 ||
      this.seeking
    ) {
      return;
    }

    this.seeking = true;

    seekSpotify(start, error => {
      this.seeking = false;

      if (error) {
        this.setState({
          loopEnabled: false,
          error: 'Could not seek Spotify playback.'
        });
      }
    });
  }

  setStart() {
    this.setState({
      start: this.state.position,
      end: null,
      loopEnabled: false,
      error: ''
    });
  }

  setEnd() {
    const { position, start } = this.state;

    if (start === null) {
      this.setState({ error: 'Set point A first.' });
      return;
    }

    if (position <= start) {
      this.setState({ error: 'Point B must be after point A.' });
      return;
    }

    this.setState({
      end: position,
      loopEnabled: false,
      error: ''
    });
  }

  togglePlayPause() {
    runSpotifyCommand('playpause', error => {
      if (error) {
        this.setState({ error: 'Could not toggle Spotify playback.' });
        return;
      }

      this.setState(previous => ({
        playbackState:
          previous.playbackState === 'playing' ? 'paused' : 'playing',
        error: ''
      }));
    });
  }

  handlePrevious() {
    runSpotifyCommand('previous track', error => {
      if (error) {
        this.setState({ error: 'Could not skip to previous track.' });
        return;
      }
      this.setState({ error: '' });
      setTimeout(this.pollSpotify, 150);
    });
  }

  handleNext() {
    runSpotifyCommand('next track', error => {
      if (error) {
        this.setState({ error: 'Could not skip to next track.' });
        return;
      }
      this.setState({ error: '' });
      setTimeout(this.pollSpotify, 150);
    });
  }

  toggleShuffle() {
    const next = !this.state.shuffling;
    this.setState({ shuffling: next });
    runSpotifyCommand(`set shuffling to ${next}`, error => {
      if (error) {
        this.setState({ error: 'Could not toggle shuffle.' });
      }
    });
  }

  toggleRepeat() {
    const next = !this.state.repeating;
    this.setState({ repeating: next });
    runSpotifyCommand(`set repeating to ${next}`, error => {
      if (error) {
        this.setState({ error: 'Could not toggle repeat.' });
      }
    });
  }

  handleVolumeChange(event) {
    const volume = Number(event.target.value);
    const clamped = Math.max(0, Math.min(100, Math.round(volume)));
    this.setState({ volume: clamped });
    runSpotifyCommand(`set sound volume to ${clamped}`, error => {
      if (error) {
        this.setState({ error: 'Could not change Spotify volume.' });
      }
    });
  }

  handleSeekClick(event) {
    const { duration } = this.state;
    if (!duration) return;

    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = Math.max(
      0,
      Math.min(1, (event.clientX - rect.left) / rect.width)
    );
    const targetPosition = ratio * duration;

    this.seeking = true;
    this.setState({ position: targetPosition });

    seekSpotify(targetPosition, error => {
      this.seeking = false;
      if (error) {
        this.setState({ error: 'Could not seek Spotify playback.' });
      }
    });
  }

  toggleLoop() {
    const { start, end } = this.state;

    if (start === null || end === null || end <= start) {
      this.setState({
        error: 'Set both A and B before starting the loop.'
      });
      return;
    }

    this.setState(previous => ({
      loopEnabled: !previous.loopEnabled,
      error: ''
    }));
  }

  clearLoop() {
    this.setState({
      start: null,
      end: null,
      loopEnabled: false,
      error: ''
    });
  }

  render() {
    const {
      connected,
      trackName,
      artist,
      artworkUrl,
      duration,
      position,
      playbackState,
      volume,
      shuffling,
      repeating,
      start,
      end,
      loopEnabled,
      error
    } = this.state;

    const progress = duration
      ? Math.min(100, (position / duration) * 100)
      : 0;
    const remaining = Math.max(0, duration - position);

    return (
      <div className={styles.container}>
        <section className={styles.nowPlayingCard}>
          <div className={styles.album}>
            {artworkUrl ? (
              <img
                src={artworkUrl}
                alt={trackName || 'Album art'}
                className={styles.albumImage}
              />
            ) : (
              <i className="fas fa-music" />
            )}
          </div>

          <div className={styles.rightPane}>
            <div className={styles.trackHeader}>
              <div className={styles.trackInfo}>
                <div className={styles.trackName}>
                  {trackName ||
                    (connected ? 'Nothing playing' : 'Spotify closed')}
                </div>
                <div className={styles.artist}>
                  {artist ||
                    (connected
                      ? 'Select a track'
                      : 'Open Spotify to play')}
                </div>
              </div>
              <span
                className={
                  connected ? styles.statusDotOn : styles.statusDotOff
                }
                title={connected ? 'Spotify connected' : 'Spotify disconnected'}
              />
            </div>

            <div className={styles.transportControls}>
              <button
                className={
                  shuffling ? styles.iconButtonActive : styles.iconButton
                }
                onClick={this.toggleShuffle}
                title="Shuffle"
              >
                <i className="fas fa-random" />
              </button>

              <button
                className={styles.iconButton}
                onClick={this.handlePrevious}
                title="Previous"
              >
                <i className="fas fa-backward" />
              </button>

              <button
                className={styles.playPauseButton}
                onClick={this.togglePlayPause}
                title={playbackState === 'playing' ? 'Pause' : 'Play'}
              >
                <i
                  className={
                    playbackState === 'playing' ? 'fas fa-pause' : 'fas fa-play'
                  }
                />
              </button>

              <button
                className={styles.iconButton}
                onClick={this.handleNext}
                title="Next"
              >
                <i className="fas fa-forward" />
              </button>

              <button
                className={
                  repeating ? styles.iconButtonActive : styles.iconButton
                }
                onClick={this.toggleRepeat}
                title="Repeat"
              >
                <i className="fas fa-redo" />
              </button>
            </div>

            <div className={styles.timelineBlock}>
              <div
                className={styles.progressTrack}
                onClick={this.handleSeekClick}
                role="presentation"
              >
                <div
                  className={styles.progress}
                  style={{ width: `${progress}%` }}
                />

                {start !== null && duration > 0 && (
                  <div
                    className={styles.markerA}
                    style={{ left: `${(start / duration) * 100}%` }}
                  />
                )}

                {end !== null && duration > 0 && (
                  <div
                    className={styles.markerB}
                    style={{ left: `${(end / duration) * 100}%` }}
                  />
                )}
              </div>

              <div className={styles.timeRow}>
                <span>{formatTime(position)}</span>
                <span>-{formatTime(remaining)}</span>
              </div>
            </div>
          </div>
        </section>

        <section className={styles.volumeRow}>
          <i className={`fas fa-volume-up ${styles.volumeIcon}`} />
          <input
            type="range"
            min="0"
            max="100"
            value={volume}
            onChange={this.handleVolumeChange}
            className={styles.volumeSlider}
          />
        </section>

        <section className={styles.loopSection}>
          <div className={styles.selection}>
            <button className={styles.pointButton} onClick={this.setStart}>
              <span>A</span>
              <strong>
                {start === null ? '0:00.0' : formatPreciseTime(start)}
              </strong>
            </button>

            <button className={styles.pointButton} onClick={this.setEnd}>
              <span>B</span>
              <strong>
                {end === null ? '0:00.0' : formatPreciseTime(end)}
              </strong>
            </button>

            <button
              className={styles.clearIconButton}
              onClick={this.clearLoop}
              title="Clear A-B selection"
            >
              <i className="fas fa-times" />
            </button>
          </div>

          <button
            className={loopEnabled ? styles.stopButton : styles.loopButton}
            onClick={this.toggleLoop}
          >
            {loopEnabled ? 'Stop looping' : 'Start A–B loop'}
          </button>
        </section>

        {error && <div className={styles.error}>{error}</div>}
      </div>
    );
  }
}
