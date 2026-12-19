import {ChevronLeft, ChevronRight} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {useCallback, useEffect, useRef, useState} from 'react';
import {IconButton} from '../../ui';
import styles from './ReaderPage.module.css';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfViewerProps {
  file: File;
  initialPage?: number;
  onPageChange: (page: number) => void;
}

export function PdfViewer({file, initialPage = 1, onPageChange}: PdfViewerProps) {
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [pageNumber, setPageNumber] = useState(Math.max(1, initialPage));
  const [error, setError] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const swipeRef = useRef<{x: number; y: number} | null>(null);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    setPdfDoc(null);
    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;

    file
      .arrayBuffer()
      .then((buf) => {
        if (cancelled) return null;
        loadingTask = pdfjsLib.getDocument({data: new Uint8Array(buf)});
        return loadingTask.promise;
      })
      .then((doc) => {
        if (!doc || cancelled) return;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        const clamped = Math.min(doc.numPages, Math.max(1, initialPage));
        setPageNumber(clamped);
      })
      .catch(() => {
        if (!cancelled) {
          setError('Shelf could not render this PDF. Use Save a copy to open it elsewhere.');
        }
      });

    return () => {
      cancelled = true;
      if (loadingTask) {
        void loadingTask.destroy();
      }
    };
  }, [file, initialPage]);

  const goToPage = useCallback(
    (next: number) => {
      if (!numPages) return;
      const clamped = Math.min(numPages, Math.max(1, next));
      setPageNumber(clamped);
      onPageChange(clamped);
      window.scrollTo(0, 0);
    },
    [numPages, onPageChange],
  );

  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;

    const renderPage = async () => {
      setRendering(true);
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled || !canvasRef.current) return;
        const containerWidth = containerRef.current?.clientWidth || 720;
        const baseViewport = page.getViewport({scale: 1});
        const targetWidth = Math.min(860, Math.max(260, containerWidth));
        const cssScale = targetWidth / baseViewport.width;
        const dpr = window.devicePixelRatio || 1;
        const viewport = page.getViewport({scale: cssScale * dpr});

        const canvas = canvasRef.current;
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${Math.floor(baseViewport.width * cssScale)}px`;
        canvas.style.height = `${Math.floor(baseViewport.height * cssScale)}px`;

        const context = canvas.getContext('2d');
        if (!context) return;
        renderTask = page.render({canvasContext: context, viewport, canvas});
        await renderTask.promise;
      } catch (err) {
        if ((err as {name?: string})?.name !== 'RenderingCancelledException' && !cancelled) {
          setError('Shelf could not render this page.');
        }
      } finally {
        if (!cancelled) setRendering(false);
      }
    };

    void renderPage();

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdfDoc, pageNumber]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if ((event.target as Element)?.closest('button, select, input, a, dialog')) return;
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        goToPage(pageNumber - 1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        goToPage(pageNumber + 1);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [goToPage, pageNumber]);

  if (error) {
    return (
      <div>
        <h2 className="type-h2">Preview unavailable</h2>
        <p className="type-body">{error}</p>
      </div>
    );
  }

  if (!pdfDoc) {
    return <p className="type-body">Opening PDF...</p>;
  }

  return (
    <div
      ref={containerRef}
      className={styles.pdfViewer}
      onTouchStart={(e) => {
        swipeRef.current =
          e.touches.length === 1 ? {x: e.touches[0].clientX, y: e.touches[0].clientY} : null;
      }}
      onTouchEnd={(e) => {
        if (!swipeRef.current) return;
        const dx = e.changedTouches[0].clientX - swipeRef.current.x;
        const dy = e.changedTouches[0].clientY - swipeRef.current.y;
        swipeRef.current = null;
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
          goToPage(pageNumber + (dx < 0 ? 1 : -1));
        }
      }}
    >
      <div className={styles.pdfControls}>
        <IconButton
          variant="secondary"
          aria-label="Previous PDF page"
          disabled={pageNumber <= 1}
          onClick={() => goToPage(pageNumber - 1)}
        >
          <ChevronLeft size={20} strokeWidth={1.75} />
        </IconButton>
        <select
          className="select"
          aria-label="PDF page"
          value={pageNumber}
          onChange={(e) => goToPage(Number(e.target.value))}
        >
          {Array.from({length: numPages}, (_, i) => i + 1).map((p) => (
            <option key={p} value={p}>
              Page {p} of {numPages}
            </option>
          ))}
        </select>
        <IconButton
          variant="secondary"
          aria-label="Next PDF page"
          disabled={pageNumber >= numPages}
          onClick={() => goToPage(pageNumber + 1)}
        >
          <ChevronRight size={20} strokeWidth={1.75} />
        </IconButton>
      </div>
      <canvas
        ref={canvasRef}
        className={styles.pdfCanvas}
        aria-label={`PDF page ${pageNumber} of ${numPages}`}
      />
      {rendering && (
        <p className="type-small" style={{color: 'var(--muted)'}}>
          Rendering page...
        </p>
      )}
    </div>
  );
}
