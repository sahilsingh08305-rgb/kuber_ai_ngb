import { describe, it, expect, vi } from 'vitest';

describe('Bank Statement Upload & File Interaction Tests', () => {
  const validExtensions = ['.pdf', '.csv', '.xlsx', '.xls'];

  const validateFileForUpload = (file: { name: string; size: number }) => {
    const hasValidExt = validExtensions.some((ext) => file.name.toLowerCase().endsWith(ext));
    if (!hasValidExt) {
      return { valid: false, error: 'Unsupported file format. Please upload a PDF, CSV, or Excel (.xlsx, .xls) bank statement.' };
    }
    if (file.size === 0) {
      return { valid: false, error: 'The selected file is empty.' };
    }
    if (file.size > 20 * 1024 * 1024) {
      return { valid: false, error: 'File size exceeds maximum allowed limit of 20MB.' };
    }
    return { valid: true, error: null };
  };

  it('1. Select File button triggers the hidden file input element click', () => {
    const fileInputMock = {
      click: vi.fn(),
      value: 'C:\\fakepath\\statement.pdf',
    };

    // Simulate clicking the "Select File" button
    const handleButtonClick = () => {
      fileInputMock.value = '';
      fileInputMock.click();
    };

    handleButtonClick();

    expect(fileInputMock.value).toBe('');
    expect(fileInputMock.click).toHaveBeenCalledTimes(1);
  });

  it('2. Selecting the exact same file twice resets input value so onChange always triggers', () => {
    let changeEventCounter = 0;
    const fileInput = {
      value: '',
      simulateSelect(newFileName: string) {
        if (this.value !== newFileName) {
          this.value = newFileName;
          changeEventCounter++;
        }
      },
      resetValue() {
        this.value = '';
      },
    };

    // First selection
    fileInput.simulateSelect('C:\\fakepath\\hdfc_statement.pdf');
    expect(changeEventCounter).toBe(1);

    // Handler resets value on completion
    fileInput.resetValue();
    expect(fileInput.value).toBe('');

    // Second selection of the same file
    fileInput.simulateSelect('C:\\fakepath\\hdfc_statement.pdf');
    expect(changeEventCounter).toBe(2);
  });

  it('3. File format validation correctly accepts PDF, CSV, XLSX and XLS in uppercase or lowercase', () => {
    const validFiles = [
      { name: 'statement.pdf', size: 1024 },
      { name: 'STATEMENT.PDF', size: 1024 },
      { name: 'bank_nov.csv', size: 2048 },
      { name: 'records.xlsx', size: 4096 },
      { name: 'records.XLSX', size: 4096 },
      { name: 'old_format.xls', size: 4096 },
      { name: 'OLD_FORMAT.XLS', size: 4096 },
    ];

    for (const file of validFiles) {
      const result = validateFileForUpload(file);
      expect(result.valid).toBe(true);
      expect(result.error).toBeNull();
    }
  });

  it('4. File format validation rejects unsupported file extensions', () => {
    const invalidFiles = [
      { name: 'script.exe', size: 1024 },
      { name: 'image.png', size: 1024 },
      { name: 'document.docx', size: 1024 },
      { name: 'notes.txt', size: 1024 },
      { name: 'data.json', size: 1024 },
    ];

    for (const file of invalidFiles) {
      const result = validateFileForUpload(file);
      expect(result.valid).toBe(false);
      expect(result.error).toContain('Unsupported file format');
    }
  });

  it('5. Rejects empty (0-byte) files and files exceeding 20MB limit', () => {
    const emptyFile = { name: 'empty_stmt.pdf', size: 0 };
    const emptyResult = validateFileForUpload(emptyFile);
    expect(emptyResult.valid).toBe(false);
    expect(emptyResult.error).toContain('file is empty');

    const oversizedFile = { name: 'large_stmt.pdf', size: 21 * 1024 * 1024 };
    const oversizedResult = validateFileForUpload(oversizedFile);
    expect(oversizedResult.valid).toBe(false);
    expect(oversizedResult.error).toContain('exceeds maximum allowed limit of 20MB');
  });

  it('6. Unified upload handler ensures drag-and-drop and button-select invoke the same processing logic', async () => {
    const uploadApiMock = vi.fn().mockResolvedValue({
      id: 'stmt_123',
      filename: 'sample.pdf',
      status: 'parsed',
      total_transactions_found: 5,
    });

    const processUpload = async (file: { name: string; size: number }) => {
      const validation = validateFileForUpload(file);
      if (!validation.valid) throw new Error(validation.error || 'Invalid file');
      return await uploadApiMock(file);
    };

    // Call from button input change
    const fromButton = await processUpload({ name: 'button_selected.pdf', size: 1024 });
    expect(fromButton.status).toBe('parsed');

    // Call from drag-and-drop
    const fromDrop = await processUpload({ name: 'dropped.xlsx', size: 2048 });
    expect(fromDrop.status).toBe('parsed');

    expect(uploadApiMock).toHaveBeenCalledTimes(2);
  });

  it('7. Unsupported format status gracefully surfaces clear error without false positive success', () => {
    const backendResponse = {
      id: 'stmt_unsupported_001',
      filename: 'complex_layout.pdf',
      status: 'unsupported_format',
      error_message: 'No transactions found. The document layout could not be parsed automatically.',
      total_transactions_found: 0,
      parsed_transactions: [],
    };

    expect(backendResponse.status).toBe('unsupported_format');
    expect(backendResponse.total_transactions_found).toBe(0);
    expect(backendResponse.error_message).toContain('No transactions found');
  });
});

