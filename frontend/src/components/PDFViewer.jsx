import { FileText, Download, ExternalLink } from 'lucide-react';

function PDFViewer({ src, filename = 'invoice.pdf' }) {
  if (!src) {
    return (
      <div className="flex flex-col items-center justify-center rounded-lg border border-gray-200 bg-white p-8 text-center shadow-xs">
        <div className="flex h-10 w-10 items-center justify-center rounded-md bg-gray-100 text-gray-400">
          <FileText size={18} />
        </div>
        <p className="mt-3 text-xs font-semibold text-gray-700">No PDF Generated</p>
        <p className="mt-1 text-[11px] text-gray-400">Generate an invoice to view and download the PDF document.</p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4 shadow-xs">
      <div className="h-64 w-full overflow-hidden rounded-md bg-gray-50 border border-gray-100">
        <iframe title="PDF Document Viewer" src={src} className="h-full w-full border-0" />
      </div>
      <div className="mt-3 flex items-center justify-between text-xs">
        <div className="flex items-center gap-1.5 text-gray-600">
          <FileText size={14} className="text-gray-400" />
          <span className="font-medium text-gray-700">{filename}</span>
        </div>
        <div className="flex gap-2">
          <a
            href={src}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-md border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50 shadow-xs transition"
          >
            <ExternalLink size={12} />
            <span>Open</span>
          </a>
          <a
            href={src}
            download={filename}
            className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-3 py-1 text-xs font-medium text-white shadow-xs hover:bg-blue-700 transition"
          >
            <Download size={12} />
            <span>Download</span>
          </a>
        </div>
      </div>
    </div>
  );
}

export default PDFViewer;
