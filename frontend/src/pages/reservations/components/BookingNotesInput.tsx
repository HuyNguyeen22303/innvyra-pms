import React, { useState } from 'react';
import { Input } from 'antd';

export interface BookingNotesInputProps {
  initialValue?: string;
  resetKey: number;
  onChange: (val: string) => void;
}

export const BookingNotesInput: React.FC<BookingNotesInputProps> = React.memo(
  ({ initialValue = '', resetKey, onChange }) => {
    const [value, setValue] = useState<string>(initialValue);
    const [prevResetKey, setPrevResetKey] = useState<number>(resetKey);

    if (resetKey !== prevResetKey) {
      setPrevResetKey(resetKey);
      setValue(initialValue);
    }

    const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      const nextValue = e.target.value;
      setValue(nextValue);
      onChange(nextValue);
    };

    return (
      <Input.TextArea
        rows={3}
        value={value}
        onChange={handleChange}
        placeholder="VD: Khách yêu cầu tầng cao, check-in muộn sau 19:00, xuất hóa đơn công ty..."
        maxLength={1000}
        showCount
      />
    );
  },
);
