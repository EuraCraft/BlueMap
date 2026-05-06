<template>
  <div id="app" :class="{
    'theme-light': appState.theme === 'light',
    'theme-dark': appState.theme === 'dark',
    'theme-contrast': appState.theme === 'contrast',
    'embedded-mode': appState.ui.embeddedMode
  }">
    <FreeFlightMobileControls v-if="mapViewer.mapState === 'loaded' && appState.controls.state === 'free'" />
    <ZoomButtons v-if="showMapMenu && appState.controls.showZoomButtons && appState.controls.state !== 'free'" />
    <ControlBar />
    <div v-if="mapViewer.mapState !== 'loaded'" class="map-state-message">{{ $t("map." + mapViewer.mapState) }}</div>
    <MainMenu :menu="appState.menu" />
  </div>
</template>

<script>
import ControlBar from "./components/ControlBar/ControlBar.vue";
import MainMenu from "./components/Menu/MainMenu.vue";
import FreeFlightMobileControls from "./components/Controls/FreeFlightMobileControls.vue";
import ZoomButtons from "./components/Controls/ZoomButtons.vue";

export default {
  name: 'App',
  components: {
    FreeFlightMobileControls,
    MainMenu,
    ControlBar,
    ZoomButtons
  },
  computed: {
    showMapMenu() {
      return !this.appState.ui.hideMapMenu && (this.mapViewer.mapState === "loading" || this.mapViewer.mapState === "loaded");
    }
  },
  data() {
    return {
      appState: this.$bluemap.appState,
      mapViewer: this.$bluemap.mapViewer.data
    }
  }
}
</script>

<style lang="scss">
  @import "./scss/global.scss";

  #map-container {
    position: absolute;
    width: 100%;
    height: 100%;
  }

  #app {
    position: absolute;
    width: 100%;
    height: 100%;

    z-index: 10000; // put over bluemap markers

    pointer-events: none;

    font-size: 1rem;
    @media (max-width: $mobile-break) {
      font-size: 1.5rem;
    }

    .map-state-message {
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      color: var(--theme-fg-light);
      line-height: 1em;
      text-align: center;
    }

    &.embedded-mode {
      --theme-bg: rgba(9, 14, 31, 0.82);
      --theme-bg-hover: rgba(32, 48, 82, 0.88);
      --theme-bg-light: rgba(69, 129, 255, 0.38);
      --theme-fg: #edf4ff;
      --theme-fg-light: #93a2c2;
      --theme-switch-button-on: #3578ff;
      --theme-stars-day: #cfe2ff;
      --theme-moon-day: #7eddf2;
      --theme-stars-night: #3e4f75;
      --theme-moon-night: #0b1020;

      font-family: 'Quicksand', system-ui, sans-serif;
      font-size: 14px;
      color: var(--theme-fg);

      .control-bar,
      #zoom-buttons,
      .side-menu,
      .map-state-message,
      .bm-marker-labelpopup,
      .bm-marker-popup {
        backdrop-filter: blur(16px) saturate(130%);
        -webkit-backdrop-filter: blur(16px) saturate(130%);
      }

      .control-bar {
        top: 0.85rem;
        left: 0.85rem;
        right: 0.85rem;
        width: auto;
        max-width: max-content;
        height: 2.55rem;
        margin: 0;
        overflow: hidden;
        border: 1px solid rgba(132, 156, 214, 0.24);
        border-radius: 8px;
        background: linear-gradient(180deg, rgba(13, 20, 43, 0.88), rgba(7, 11, 24, 0.78));
        box-shadow: 0 18px 42px rgba(0, 0, 0, 0.28);
        filter: none;

        > .space {
          width: 0.35rem;
        }

        > .space.greedy,
        > .pos-input,
        > .compass {
          display: none;
        }
      }

      .svg-button,
      .number-input {
        min-width: 2.55rem;
        min-height: 2.55rem;
        background: transparent;
        color: var(--theme-fg);
        transition: background-color 0.18s ease, color 0.18s ease;

        svg {
          height: 1.35rem;
          fill: var(--theme-fg-light);
          transition: fill 0.18s ease, transform 0.18s ease;
        }

        &:hover,
        &.active {
          background-color: rgba(53, 120, 255, 0.16);
          color: #ffffff;

          svg {
            fill: #8fb8ff;
          }
        }

        &:active {
          background-color: rgba(126, 221, 242, 0.22);
          color: #ffffff;
        }
      }

      .day-night-switch.active svg {
        fill: #7eddf2;
      }

      #zoom-buttons {
        right: 0.85rem;
        bottom: 0.85rem;
        width: 2.55rem;
        margin: 0;
        overflow: hidden;
        border: 1px solid rgba(132, 156, 214, 0.24);
        border-radius: 8px;
        background: rgba(8, 13, 29, 0.78);
        box-shadow: 0 16px 36px rgba(0, 0, 0, 0.28);
        filter: none;
      }

      .side-menu {
        max-width: 21rem;
        border-right: 1px solid rgba(132, 156, 214, 0.22);
        background: linear-gradient(180deg, rgba(10, 15, 33, 0.96), rgba(5, 9, 22, 0.94));
        box-shadow: 24px 0 60px rgba(0, 0, 0, 0.35);
        filter: none;

        > .title {
          height: 2.55rem;
          padding: 0 3.2rem;
          border-bottom: 1px solid rgba(132, 156, 214, 0.16);
          color: #dce8ff;
          font-size: 0.78rem;
          font-weight: 800;
          letter-spacing: 0.18em;
          line-height: 2.55rem;
          text-transform: uppercase;
        }

        > .content {
          height: calc(100% - 2.55rem - 1px);
          padding: 0.75rem;
        }
      }

      .side-menu .simple-button,
      .side-menu .marker-set,
      .side-menu .marker-item {
        border-radius: 6px;
      }

      .side-menu .simple-button {
        min-height: 2.25rem;
        padding: 0 0.65rem;
        color: #e8efff;
        font-size: 0.82rem;
        font-weight: 700;
        line-height: 2.25rem;
      }

      .side-menu .text-input,
      .choice-box {
        border: 1px solid rgba(132, 156, 214, 0.18);
        border-radius: 6px;
        background: rgba(255, 255, 255, 0.045);
      }

      .choice-box {
        overflow: hidden;
      }

      .choice-box .title,
      .choice-box .choice {
        padding: 0.45rem 0.6rem;
      }

      .choice-box .choices .choice.selected {
        background: rgba(53, 120, 255, 0.28);
        color: #ffffff;
      }

      .map-state-message {
        min-width: 12rem;
        padding: 0.9rem 1rem;
        border: 1px solid rgba(132, 156, 214, 0.2);
        border-radius: 8px;
        background: rgba(8, 13, 29, 0.78);
        color: #dce8ff;
        font-size: 0.88rem;
        font-weight: 700;
        letter-spacing: 0.02em;
        box-shadow: 0 18px 42px rgba(0, 0, 0, 0.28);
      }
    }

    @media (max-width: $mobile-break) {
      &.embedded-mode {
        font-size: 13px;

        .control-bar {
          top: 0.5rem;
          left: 0.5rem;
          right: 0.5rem;
          max-width: calc(100% - 1rem);
          overflow-x: auto;
          scrollbar-width: none;

          &::-webkit-scrollbar {
            display: none;
          }
        }

        .control-bar > .thin-hide {
          display: flex;
        }

        .side-menu {
          max-width: min(22rem, 88vw);
        }
      }
    }
  }
</style>
