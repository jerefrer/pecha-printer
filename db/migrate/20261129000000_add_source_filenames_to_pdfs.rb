class AddSourceFilenamesToPdfs < ActiveRecord::Migration[8.1]
  def change
    add_column :pdfs, :source_filenames, :text
  end
end
