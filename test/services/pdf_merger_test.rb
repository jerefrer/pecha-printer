require "test_helper"

class PdfMergerTest < ActiveSupport::TestCase
  setup do
    skip "pdfunite not installed; install poppler-utils" unless system("which", "pdfunite", out: File::NULL, err: File::NULL)
    @dir = Dir.mktmpdir
  end

  teardown do
    FileUtils.rm_rf(@dir) if @dir
  end

  test "should merge pages in the given order when given several PDFs" do
    output = File.join(@dir, "merged.pdf")

    PdfMerger.call(paths: [ fixture("single_page_b.pdf"), fixture("single_page_a.pdf") ], output_path: output)

    assert_equal 2, page_count(output)
    assert_equal "Page 2", page_text(output, 1)
  end

  test "should raise when an input is not a PDF" do
    not_a_pdf = File.join(@dir, "notes.pdf")
    File.write(not_a_pdf, "just some text")

    error = assert_raises(PdfMerger::Error) do
      PdfMerger.call(paths: [ fixture("single_page_a.pdf"), not_a_pdf ], output_path: File.join(@dir, "out.pdf"))
    end
    assert_match(/\Apdfunite failed/, error.message)
  end

  private

  def fixture(name)
    file_fixture(name).to_s
  end

  def page_count(path)
    `pdfinfo #{Shellwords.escape(path)}`[/Pages:\s+(\d+)/, 1].to_i
  end

  def page_text(path, page)
    `pdftotext -f #{page} -l #{page} #{Shellwords.escape(path)} -`.strip
  end
end
