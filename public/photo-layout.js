(function () {
    "use strict";

    function photoWidths(ratios, width, gap, targetHeight) {
        const widths = [];
        let start = 0;
        while (start < ratios.length) {
            let end = start + 1;
            let ratioSum = ratios[start];
            let height = width / ratioSum;
            while (end < ratios.length && height > targetHeight) {
                const nextRatioSum = ratioSum + ratios[end];
                const nextHeight = (width - gap * (end - start)) / nextRatioSum;
                if (nextHeight <= 0 || targetHeight - nextHeight > height - targetHeight) break;
                ratioSum = nextRatioSum;
                height = nextHeight;
                end += 1;
            }
            if (end === ratios.length) height = Math.min(height, targetHeight);
            // Leave room for subpixel rounding so a fitted row does not wrap early.
            height = Math.max(0, height - 0.25 / ratioSum);
            for (; start < end; start += 1) widths.push(ratios[start] * height);
        }
        return widths;
    }

    function observe(container) {
        let frame;
        let lastWidth = 0;

        function refresh() {
            if (frame !== undefined) return;
            frame = requestAnimationFrame(() => {
                frame = undefined;
                const width = container.getBoundingClientRect().width;
                const styles = getComputedStyle(container);
                const rowHeight = parseFloat(styles.getPropertyValue("--photo-row-height"));
                if (!width || !rowHeight) return;
                const targetHeight = Math.min(rowHeight, width / 2.4);
                const gap = parseFloat(styles.columnGap) || 0;
                const cards = Array.from(container.children);
                const ratios = cards.map((card) => {
                    const media = card.querySelector("img, video");
                    if (!media || media.tagName === "VIDEO") {
                        return media?.videoWidth && media.videoHeight ? media.videoWidth / media.videoHeight : 16 / 9;
                    }
                    return media.naturalWidth && media.naturalHeight ? media.naturalWidth / media.naturalHeight : 4 / 3;
                });
                const widths = photoWidths(ratios, width, gap, targetHeight);
                cards.forEach((card, index) => {
                    card.style.setProperty("--photo-layout-width", `${widths[index]}px`);
                });
            });
        }

        const observer = new ResizeObserver(() => {
            const width = container.getBoundingClientRect().width;
            if (width === lastWidth) return;
            lastWidth = width;
            refresh();
        });
        observer.observe(container);
        container.addEventListener("load", refresh, true);
        container.addEventListener("loadedmetadata", refresh, true);
        refresh();

        return {
            refresh,
            disconnect() {
                observer.disconnect();
                container.removeEventListener("load", refresh, true);
                container.removeEventListener("loadedmetadata", refresh, true);
                if (frame !== undefined) cancelAnimationFrame(frame);
            }
        };
    }

    if (typeof module !== "undefined") module.exports = { photoWidths };
    else window.straclasePhotoLayout = { observe };
}());
