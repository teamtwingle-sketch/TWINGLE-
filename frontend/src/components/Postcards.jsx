export default function Postcards() {
    return (
        <div className="postcards">
            <div className="date-print">
                <img src="/date.webp" fetchPriority="high" alt="A couple laughing together by the backwaters" width="1100" height="1100" />
            </div>
            <div className="kerala-print">
                <img src="/kerala.webp" alt="Houseboat at sunset in Kerala" width="760" height="760" />
                <div>Kerala
                    <svg viewBox="0 0 38 35" aria-hidden="true">
                        <path d="M15 31C-9 7 10-6 17 14C22-2 46-1 25 21L14 32" />
                    </svg>
                </div>
            </div>
            <svg className="sketch-heart" viewBox="0 0 124 116" aria-hidden="true">
                <path d="M45 106 C36 93 -5 40 17 16 C32 0 55 19 57 48 C75 18 118 18 111 48 C106 68 68 85 38 104" />
            </svg>
            <svg className="sketch-rays" viewBox="0 0 78 74" aria-hidden="true">
                <path d="M9 21L40 43M6 60L32 62M51 6L61 31" />
            </svg>
            <svg className="sketch-loop" viewBox="0 0 320 98" aria-hidden="true">
                <path strokeDasharray="7 8" d="M4 21C56 67 184 101 184 43C184 8 118 22 151 61C181 97 252 85 298 28" />
                <path d="M276 30L302 21L302 49" />
            </svg>
        </div>
    );
}
