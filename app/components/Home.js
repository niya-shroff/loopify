
import React, { Component } from 'react';
import { execFile } from 'child_process';

import styles from './Home.css';

const READ_SPOTIFY = `
tell application "Spotify"
  set trackName to name of current track
  set artistName to artist of current track
  set trackDuration to duration of current track
  set currentPosition to player position
  set playbackState to player state as string
  set currentVolume to sound volume

  return trackName & "|||" & artistName & "|||" & (trackDuration as string) & "|||" & (currentPosition as string) & "|||" & playbackState & "|||" & (currentVolume as string)
end tell
`;

const readSpotify = callback => {
  execFile('osascript', ['-e', READ_SPOTIFY], (error, stdout) => {
    if (error) {
      callback(error);
      return;
    }

    const parts = stdout.trim().split('|||');

    if (parts.length !== 6) {
      callback(new Error('Could not read Spotify playback information'));
      return;
    }

    callback(null, {
      name: parts[0],
      artist: parts[1],
      duration: Number(parts[2]) / 1000,
      position: Number(parts[3]),
      playbackState: parts[4],
      volume: Number(parts[5])
    });
  });
};

const seekSpotify = (position, callback) => {
  const script = `
    tell application "Spotify"
      set player position to ${Number(position)}
    end tell
  `;

  execFile('osascript', ['-e', script], callback);
};

const toggleSpotifyPlayback = callback => {
  execFile('osascript', ['-e', 'tell application "Spotify" to playpause'], callback);
};

const previousTrackSpotify = callback => {
  execFile('osascript', ['-e', 'tell application "Spotify" to previous track'], callback);
};

const nextTrackSpotify = callback => {
  execFile('osascript', ['-e', 'tell application "Spotify" to next track'], callback);
};

const setSpotifyVolume = (volume, callback) => {
  const clamped = Math.max(0, Math.min(100, Math.round(Number(volume))));
  execFile(
    'osascript',
    ['-e', `tell application "Spotify" to set sound volume to ${clamped}`],
    callback
  );
};

const formatTime = seconds => {
  if (!Number.isFinite(seconds)) return '00:00.0';

  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;

  return `${String(minutes).padStart(2, '0')}:${remaining
    .toFixed(1)
    .padStart(4, '0')}`;
};

export default class Home extends Component {
  constructor(props) {
    super(props);

    this.state = {
      connected: false,
      trackName: 'Waiting for Spotify...',
      artist: '',
      duration: 0,
      position: 0,
      playbackState: 'stopped',
      volume: 50,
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

    readSpotify((error, track) => {
      this.polling = false;

      if (error) {
        this.setState({
          connected: false,
          error: 'Cannot communicate with Spotify. Check macOS Automation permissions.'
        });
        return;
      }

      const trackKey = `${track.name}|||${track.artist}`;
      const previousKey = this.trackKey;

      if (previousKey && previousKey !== trackKey) {
        this.trackKey = trackKey;

        this.setState({
          ...track,
          connected: true,
          start: null,
          end: null,
          loopEnabled: false,
          error: ''
        });

        return;
      }

      this.trackKey = trackKey;

      this.setState({
        ...track,
        connected: true,
        error: ''
      }, () => {
        this.checkLoop();
      });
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
    toggleSpotifyPlayback(error => {
      if (error) {
        this.setState({
          error: 'Could not toggle Spotify playback.'
        });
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
    previousTrackSpotify(error => {
      if (error) {
        this.setState({ error: 'Could not skip to previous track.' });
        return;
      }
      this.setState({ error: '' });
      setTimeout(this.pollSpotify, 150);
    });
  }

  handleNext() {
    nextTrackSpotify(error => {
      if (error) {
        this.setState({ error: 'Could not skip to next track.' });
        return;
      }
      this.setState({ error: '' });
      setTimeout(this.pollSpotify, 150);
    });
  }

  handleVolumeChange(event) {
    const volume = Number(event.target.value);
    this.setState({ volume });
    setSpotifyVolume(volume, error => {
      if (error) {
        this.setState({ error: 'Could not change Spotify volume.' });
      }
    });
  }

  handleSeekClick(event) {
    const { duration } = this.state;
    if (!duration) return;

    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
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
      duration,
      position,
      playbackState,
      volume,
      start,
      end,
      loopEnabled,
      error
    } = this.state;

    const progress = duration
      ? Math.min(100, (position / duration) * 100)
      : 0;

    return (
      <div className={styles.container}>
        <header className={styles.header}>
          <div className={styles.brand}>
            <span className={styles.brandIcon}>↻</span>
            LOOPIFY
          </div>

          <span className={connected ? styles.connected : styles.disconnected}>
            {connected ? '● SPOTIFY CONNECTED' : '○ DISCONNECTED'}
          </span>
        </header>

        <section className={styles.track}>
          <div className={styles.album}>♫</div>

          <div className={styles.trackInfo}>
            <div className={styles.trackName}>{trackName}</div>
            <div className={styles.artist}>{artist || 'Open Spotify to play music'}</div>
          </div>
        </section>

        <section className={styles.timeline}>
          <div className={styles.timeRow}>
            <span>{formatTime(position)}</span>
            <span>{formatTime(duration)}</span>
          </div>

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

          <div className={styles.transportControls}>
            <button
              className={styles.transportButton}
              onClick={this.handlePrevious}
              title="Previous track"
            >
              Prev
            </button>
            <button
              className={styles.playPauseButton}
              onClick={this.togglePlayPause}
              title={playbackState === 'playing' ? 'Pause' : 'Play'}
            >
              {playbackState === 'playing' ? 'Pause' : 'Play'}
            </button>
            <button
              className={styles.transportButton}
              onClick={this.handleNext}
              title="Next track"
            >
              Next
            </button>
          </div>

          <div className={styles.volumeRow}>
            <span className={styles.volumeLabel}>VOL</span>
            <input
              type="range"
              min="0"
              max="100"
              value={volume}
              onChange={this.handleVolumeChange}
              className={styles.volumeSlider}
            />
            <span className={styles.volumeValue}>{volume}%</span>
          </div>
        </section>

        <section className={styles.selection}>
          <div className={styles.point}>
            <span>START POINT</span>
            <strong>{start === null ? '--:--.-' : formatTime(start)}</strong>
            <button onClick={this.setStart}>Set A</button>
          </div>

          <div className={styles.point}>
            <span>END POINT</span>
            <strong>{end === null ? '--:--.-' : formatTime(end)}</strong>
            <button onClick={this.setEnd}>Set B</button>
          </div>
        </section>

        <button
          className={loopEnabled ? styles.stopButton : styles.loopButton}
          onClick={this.toggleLoop}
        >
          {loopEnabled ? '■ Stop looping' : '↻ Start A–B loop'}
        </button>

        <button className={styles.clearButton} onClick={this.clearLoop}>
          Clear selection
        </button>

        {error && <div className={styles.error}>{error}</div>}

        <footer className={styles.footer}>
          Loopify · Spotify desktop companion
        </footer>
      </div>
    );
  }
}