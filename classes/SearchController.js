class SearchController {
    /**
     * @param {AppState} state
     * @param {DataFetcher} fetcher
     * @param {AppShell} appShell
     * @param {LyricsController} lyricsController
     */
    constructor(state, fetcher, appShell, lyricsController) {
        this.state = state;
        this.fetcher = fetcher;
        this.appShell = appShell;
        this.lyricsController = lyricsController;

        /** @type {HTMLInputElement | null} */
        this.searchInput = document.querySelector('#song-name');
        /** @type {HTMLButtonElement | null} */
        this.searchButton = document.querySelector('#search');
        /** @type {HTMLButtonElement | null} */
        this.makeMyOwnButton = document.querySelector('#make-my-own');

        /** @type {Element | null} */
        this.cloneableSelectSong = document.querySelector(
            '.select-song.cloneable'
        );
        /** @type {Element | null} */
        this.songSelection = document.querySelector('.song-selection');

        /** @type {Element | null} */
        this.countrySelect = document.querySelector('#country-select');
        /** @type {HTMLButtonElement | null} */
        this.countryTrigger = document.querySelector('.country-select-trigger');
        /** @type {Element | null} */
        this.countryCodeEl = document.querySelector('.country-select-code');
        /** @type {Element | null} */
        this.countryDropdown = document.querySelector('.country-select-dropdown');

        this.initCountrySelect();
        this.registerListeners();
    }

    initCountrySelect() {
        if (!this.countrySelect || !this.countryTrigger || !this.countryCodeEl || !this.countryDropdown) {
            return;
        }

        const currentCode = this.fetcher.getCountryCode();
        this.countryCodeEl.textContent = currentCode;

        COUNTRIES.forEach(([code, name]) => {
            const option = document.createElement('div');
            option.classList.add('country-select-option');
            if (code === currentCode) {
                option.classList.add('selected');
            }
            option.setAttribute('role', 'option');
            option.dataset.code = code;
            option.textContent = `${code} - ${name}`;

            option.addEventListener('click', () => {
                this.fetcher.setCountryCode(code);
                this.updateCountryUI(code);
                this.closeCountryDropdown();
            });

            this.countryDropdown.append(option);
        });

        this.fetcher.onCountryDetected = (code) => {
            this.updateCountryUI(code);
        };
    }

    /**
     * Updates the displayed country code and selected dropdown option.
     *
     * @param {string} code
     */
    updateCountryUI(code) {
        if (this.countryCodeEl) {
            this.countryCodeEl.textContent = code;
        }
        if (this.countryDropdown) {
            this.countryDropdown
                .querySelectorAll('.country-select-option')
                .forEach((option) => {
                    option.classList.toggle('selected', option.dataset.code === code);
                });
        }
    }

    toggleCountryDropdown() {
        if (!this.countrySelect || !this.countryDropdown || !this.countryTrigger) {
            return;
        }
        const isOpen = !this.countryDropdown.classList.contains('hidden');
        if (isOpen) {
            this.closeCountryDropdown();
        } else {
            this.countryDropdown.classList.remove('hidden');
            this.countrySelect.classList.add('open');
            this.countryTrigger.setAttribute('aria-expanded', 'true');
            const selected = this.countryDropdown.querySelector('.country-select-option.selected');
            if (selected) {
                selected.scrollIntoView({ block: 'nearest' });
            }
        }
    }

    closeCountryDropdown() {
        if (!this.countrySelect || !this.countryDropdown || !this.countryTrigger) {
            return;
        }
        this.countryDropdown.classList.add('hidden');
        this.countrySelect.classList.remove('open');
        this.countryTrigger.setAttribute('aria-expanded', 'false');
    }

    registerListeners() {
        if (this.searchButton) {
            this.searchButton.addEventListener('click', (e) => {
                e.preventDefault();
                this.findSong();
            });
        }

        if (this.makeMyOwnButton) {
            this.makeMyOwnButton.addEventListener('click', () => {
                this.makeCustomSong();
            });
        }

        if (this.countryTrigger) {
            this.countryTrigger.addEventListener('click', (e) => {
                e.stopPropagation();
                this.toggleCountryDropdown();
            });
        }

        document.addEventListener('click', (e) => {
            if (this.countrySelect && !this.countrySelect.contains(e.target)) {
                this.closeCountryDropdown();
            }
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                this.closeCountryDropdown();
            }
        });
    }

    /**
     * Searches for a song and prepares song selection list
     */
    async findSong() {
        if (!this.searchInput || !this.searchButton) {
            return;
        }

        const name = this.searchInput.value
            .replaceAll('\\', '')
            .replaceAll('/', '')
            .trim();

        if (name === '') {
            return this.appShell.throwError(
                `Hold on! Haven't you forgotten about something?`
            );
        }

        this.searchInput.setAttribute('disabled', 'true');
        this.searchButton.setAttribute('disabled', 'true');

        this.appShell.hideError();
        this.appShell.displaySearching(SEARCHING_FOR_SONG);

        try {
            this.state.songs = await this.fetcher.getSongInfos(name, SONGS_TO_FETCH);

            if (this.state.songs.length === 0) {
                const code = this.fetcher.getCountryCode();
                const countryName =
                    COUNTRIES.find(([c]) => c === code)?.[1] || code;
                this.appShell.throwError(
                    `Oops! No songs found for "${name}" in ${countryName} (${code}).`
                );
            } else {
                this.populateSongSelection();
                this.appShell.displayScreen(2);
            }
        } catch (error) {
            console.error(error);

            const code = this.fetcher.getCountryCode();
            const countryName =
                COUNTRIES.find(([c]) => c === code)?.[1] || code;
            this.appShell.throwError(
                `Oops! Looks like we couldn't find any songs for "${name}" in ${countryName} (${code}).`
            );
        }

        this.appShell.hideSearching();
        this.searchInput.removeAttribute('disabled');
        this.searchButton.removeAttribute('disabled');
    }

    /**
     * Skips search and lyrics selection and opens screen 4 with editable placeholders.
     */
    makeCustomSong() {
        this.appShell.hideError();

        const customSong = new Song(
            {
                trackName: 'Song title goes here',
                artistName: 'Artist name goes here',
                artworkUrl100: null,
                trackTimeMillis: 0,
            },
            {
                plainLyrics:
                    'Type your own lyrics here!\nTo set a custom cover, just click on it.',
            }
        );
        customSong.isCustom = true;

        this.state.songs = [customSong];
        this.state.selectedSongIndex = 0;
        this.lyricsController.songImageController.displaySongImage();
    }

    /**
     * Creates song selection DOM elements from Song objects stored in songs variable
     */
    populateSongSelection() {
        if (!this.songSelection || !this.cloneableSelectSong) {
            return;
        }

        this.songSelection
            .querySelectorAll('.select-song:not(.cloneable)')
            .forEach((el) => el.remove());

        this.songSelection.classList.add('hidden');

        this.state.songs.forEach((song, index) => {
            const clone = this.cloneableSelectSong.cloneNode(true);

            this.loadCoverImage(clone.querySelector('img'), song);
            clone.querySelector('.name').textContent = song.name;
            clone.querySelector('.authors').textContent = song.artists
                .map((artist) => artist.name)
                .join(', ');

            clone.addEventListener('click', () => {
                this.state.selectedSongIndex = index;
                this.lyricsController.findLyrics();
            });

            clone.classList.remove('cloneable');

            this.songSelection.append(clone);
        });

        setTimeout(() => {
            this.songSelection.classList.remove('hidden');
        }, SELECTION_ANIMATION_DELAY);
    }

    /**
     * Loads a song's album cover into an img element using the Song's cached
     * cors-fetched object URL (see Song.getCoverObjectUrl), avoiding the no-cors
     * <img> request that Firefox's Opaque Response Blocking can abort.
     *
     * @param {HTMLImageElement | null} img
     * @param {Song} song
     */
    async loadCoverImage(img, song) {
        if (!img) {
            return;
        }

        const src = await song.getCoverObjectUrl();

        if (src) {
            img.addEventListener(
                'load',
                () => img.classList.add('cover-loaded'),
                { once: true }
            );
            img.setAttribute('src', src);
        }
    }
}

