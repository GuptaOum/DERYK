// The DERYK wordmark, drawn as outlines rather than live text.
//
// The letterforms come from Ethnocentric (Typodermic). That font ships under a
// free *desktop* licence whose terms forbid "web page (embedded)" / "app
// (embedded)" use, so it must not be served via @font-face. Rendering the
// wordmark as logo artwork is expressly permitted, so the five glyphs are baked
// into the path below and no font file is shipped. Tracking (0.24em) is already
// folded into the coordinates.
//
// To change the wording, the outlines have to be regenerated from the licensed
// font — this is artwork, not text.

const WORDMARK_PATH =
  'M448 669C679 669 851 523 851 328C851 136 684 0 448 0H133L0 174H448C569 174 644 233 644 328C644 436 576 495 448 495H207V256H0V669Z ' +
  'M1402 174H1836L1970 0H1195V669H1839L1971 495H1402V408H1811L1931 260H1402Z ' +
  'M3189 244C3189 91 3062 0 2852 0H2418L2280 174H2872C2947 174 2982 198 2982 252C2982 302 2949 324 2873 324H2280V669H2486V491H2789L2957 669H3230L3028 463C3130 424 3189 348 3189 244Z ' +
  'M4105 669V447L4502 0H4249L4005 275L3755 0H3490L3898 447V669Z ' +
  'M5020 0H4813V669H5020V380L5359 669H5656L5232 317L5633 0H5353L5020 273Z';

export default function DerykWordmark() {
  return (
    <span className="lg-wm">
      <svg
        className="lg-wm-svg"
        viewBox="0 0 5656 669"
        role="img"
        aria-label="DERYK"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="lg-wm-grad" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="40%" stopColor="#c9f0ff" />
            <stop offset="100%" stopColor="#5ecbff" />
          </linearGradient>
        </defs>
        {/* gradient sits underneath; the white layer above fades out on hover */}
        <path d={WORDMARK_PATH} fill="url(#lg-wm-grad)" />
        <path className="lg-wm-fill" d={WORDMARK_PATH} fill="#ffffff" />
      </svg>
      <span className="lg-wm-bar" />
    </span>
  );
}
