require "open3"

# Concatenates several PDFs, in the given order, into a single PDF with
# poppler's pdfunite (already required by the app for pdfinfo).
module PdfMerger
  class Error < StandardError; end

  module_function

  def call(paths:, output_path:)
    stdout, stderr, status = Open3.capture3("pdfunite", *paths, output_path)
    return output_path if status.success?

    detail = [ stderr, stdout ].map(&:strip).reject(&:empty?).join(" ")
    raise Error, "pdfunite failed: #{detail}"
  end
end
