require "stacked_pdf_generator"
require "tmpdir"

class PdfsController < ApplicationController
  rescue_from ActiveRecord::RecordNotFound do
    flash[:alert] = t("pdf.flash.not_found")
    redirect_to root_path
  end

  def new
    @pdf = params[:id] ? find_pdf : Pdf.new(paper_size: "A4", pages_per_sheet: 3, autoscale: "pdfjam")
  end

  def create
    # The merged PDF is written to a temporary directory; CarrierWave copies
    # it into its own storage when the record is saved.
    Dir.mktmpdir("pecha-merge") do |merge_dir|
      @pdf = Pdf.new(pdf_params.except(:files))
      assign_uploads(@pdf, uploaded_files, merge_dir)
      if @pdf.save
        result = process_pdf(@pdf)
        if result.success?
          flash[:notice] = t("pdf.flash.processed")
          redirect_to [ :edit, @pdf ]
        else
          flash[:alert] = PdfErrorTranslator.call(result.message)
          redirect_to root_path
        end
      else
        flash[:alert] = t("pdf.flash.upload_failed")
        redirect_to root_path
      end
    end
  rescue PdfMerger::Error => e
    flash[:alert] = PdfErrorTranslator.call(e.message)
    redirect_to root_path
  end

  def update
    @pdf = find_pdf
    if @pdf.update(pdf_params.except(:files))
      result = process_pdf(@pdf)
      if result.success?
        flash[:notice] = t("pdf.flash.reprocessed")
        redirect_to [ :edit, @pdf ]
      else
        flash[:alert] = PdfErrorTranslator.call(result.message)
        redirect_to root_path
      end
    else
      flash[:alert] = t("pdf.flash.invalid_arguments")
      redirect_to root_path
    end
  end

  def download
    @pdf = find_pdf
    send_file output_file_path(@pdf), type: "application/pdf", disposition: "inline"
  rescue Errno::ENOENT
    flash[:alert] = t("pdf.flash.file_not_found")
    redirect_to root_path
  end

  private

  def find_pdf
    Pdf.find_by!(token: params[:id])
  end

  def pdf_params
    permitted = params.require(:pdf).permit(
      :pages_per_sheet, :paper_size, :portrait, :pages_per_sheet, :autoscale, :sheet_margins,
      :two_sided_flipped, :crop_from_marks, files: []
    )

    # Clean up any empty border values
    permitted[:sheet_margins]&.strip!
    permitted[:sheet_margins] = nil if permitted[:sheet_margins].blank?

    permitted
  end

  def uploaded_files
    Array(pdf_params[:files]).select { |file| file.respond_to?(:original_filename) }
  end

  # One file is stored as is. Several files are merged in the order they were
  # submitted (the browser sends them in the order shown in the list), and the
  # merged PDF is named after the first one.
  def assign_uploads(pdf, files, merge_dir)
    return pdf.file = files.first if files.size <= 1

    merged_path = File.join(merge_dir, "#{File.basename(files.first.original_filename, '.*')}.pdf")
    PdfMerger.call(paths: files.map { |file| file.tempfile.path }, output_path: merged_path)
    pdf.file = File.open(merged_path)
    pdf.source_filenames = files.map(&:original_filename)
  end

  def process_pdf(pdf)
    StackedPdfGenerator.call(
      input_path: pdf.file.path,
      output_path: output_file_path(pdf),
      pages_per_sheet: pdf.pages_per_sheet,
      paper_size: pdf.paper_size,
      autoscale: pdf.autoscale,
      portrait: pdf.portrait,
      sheet_margins: pdf.sheet_margins,
      two_sided_flipped: pdf.two_sided_flipped,
      crop_from_marks: pdf.crop_from_marks
    )
  end

  def output_file_name(pdf)
    pdf.file.file.filename.gsub(/\.pdf\z/, new_extension(pdf))
  end

  def output_file_path(pdf)
    pdf.file.path.gsub(/\.pdf\z/, new_extension(pdf))
  end

  def new_extension(pdf)
    "___FOR_PRINTING_ON_#{pdf.paper_size}.pdf"
  end
end
