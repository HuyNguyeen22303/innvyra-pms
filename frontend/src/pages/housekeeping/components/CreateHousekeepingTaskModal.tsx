import React, { useEffect, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Button, Form, Input, Modal, Select, Space, Spin } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { housekeepingApi } from '../../../api/housekeeping.api.ts';
import type {
  CreateHousekeepingTaskDto,
  DirtyRoomItem,
  HousekeepingPriority,
} from '../../../types/operations.types.ts';
import { HOUSEKEEPING_PRIORITY_OPTIONS } from '../housekeeping.constants.ts';

interface CreateHousekeepingFormValues {
  roomId: string;
  priority: HousekeepingPriority;
  notes?: string;
}

export interface CreateHousekeepingTaskModalProps {
  open: boolean;
  canCreateTask: boolean;
  initialRoom?: DirtyRoomItem;
  confirmLoading: boolean;
  getRoomTypeName: (roomTypeId: string) => string;
  onCancel: () => void;
  onSubmit: (dto: CreateHousekeepingTaskDto) => void;
}

export const CreateHousekeepingTaskModal: React.FC<CreateHousekeepingTaskModalProps> =
  React.memo(
    ({
      open,
      canCreateTask,
      initialRoom,
      confirmLoading,
      getRoomTypeName,
      onCancel,
      onSubmit,
    }) => {
      const [form] = Form.useForm<CreateHousekeepingFormValues>();
      const [selectedDirtyRoom, setSelectedDirtyRoom] = useState<
        DirtyRoomItem | undefined
      >(initialRoom);
      const [roomSearch, setRoomSearch] = useState('');
      const [roomTerm, setRoomTerm] = useState('');
      const [prevSyncKey, setPrevSyncKey] = useState<string>('');

      const syncKey = open ? `open:${initialRoom?.id ?? ''}` : 'closed';
      if (syncKey !== prevSyncKey) {
        setPrevSyncKey(syncKey);
        if (open) {
          setSelectedDirtyRoom(initialRoom);
          setRoomSearch('');
          setRoomTerm('');
        }
      }

      useEffect(() => {
        if (!open) return;
        if (initialRoom) {
          form.setFieldsValue({
            roomId: String(initialRoom.id),
            priority: 'NORMAL',
            notes: undefined,
          });
        } else {
          form.resetFields();
        }
      }, [form, initialRoom, open]);

      useEffect(() => {
        const timer = window.setTimeout(
          () => setRoomTerm(roomSearch.trim()),
          250,
        );
        return () => window.clearTimeout(timer);
      }, [roomSearch]);

      const dirtyRoomPicker = useInfiniteQuery({
        queryKey: ['dirty-rooms', 'picker', roomTerm],
        initialPageParam: 1,
        queryFn: ({ pageParam, signal }) =>
          housekeepingApi.getDirtyRooms(
            { page: pageParam, limit: 20, search: roomTerm || undefined },
            signal,
          ),
        getNextPageParam: ({ data: { pagination } }) =>
          pagination.page < pagination.totalPages
            ? pagination.page + 1
            : undefined,
        enabled: canCreateTask && open,
      });

      const roomChoices = new Map<string, DirtyRoomItem>(
        dirtyRoomPicker.data?.pages
          .flatMap(({ data }) => data.items)
          .map((room) => [room.id, room]),
      );
      if (selectedDirtyRoom && !roomChoices.has(selectedDirtyRoom.id)) {
        roomChoices.set(selectedDirtyRoom.id, selectedDirtyRoom);
      }

      const handleCancel = () => {
        form.resetFields();
        onCancel();
      };

      const handleFinish = (values: CreateHousekeepingFormValues) => {
        onSubmit({
          roomId: values.roomId,
          priority: values.priority,
          notes: values.notes?.trim() ? values.notes.trim() : undefined,
        });
      };

      return (
        <Modal
          title={
            <Space>
              <PlusOutlined style={{ color: '#1b4d3e' }} />
              <span>Tạo nhiệm vụ dọn buồng phòng mới</span>
            </Space>
          }
          open={open}
          onCancel={handleCancel}
          onOk={() => form.submit()}
          okText="Tạo nhiệm vụ"
          cancelText="Hủy"
          confirmLoading={confirmLoading}
          afterClose={() => form.resetFields()}
        >
          <Form<CreateHousekeepingFormValues>
            form={form}
            layout="vertical"
            initialValues={{ priority: 'NORMAL' }}
            onFinish={handleFinish}
          >
            <Form.Item
              name="roomId"
              label="Chọn phòng cần dọn (Chỉ hiển thị phòng Chờ dọn)"
              rules={[
                { required: true, message: 'Vui lòng chọn phòng cần dọn dẹp' },
              ]}
            >
              <Select<string>
                placeholder="Chọn số phòng..."
                showSearch
                filterOption={false}
                onSearch={setRoomSearch}
                onChange={(id) => setSelectedDirtyRoom(roomChoices.get(id))}
                loading={dirtyRoomPicker.isFetching}
                notFoundContent={
                  dirtyRoomPicker.isError ? (
                    <Button onClick={() => void dirtyRoomPicker.refetch()}>
                      Thử lại
                    </Button>
                  ) : dirtyRoomPicker.isFetching ? (
                    <Spin size="small" />
                  ) : (
                    'Không tìm thấy phòng'
                  )
                }
                onPopupScroll={({ currentTarget }) => {
                  const { scrollTop, clientHeight, scrollHeight } =
                    currentTarget;
                  if (
                    scrollTop + clientHeight >= scrollHeight - 24 &&
                    dirtyRoomPicker.hasNextPage &&
                    !dirtyRoomPicker.isFetching
                  ) {
                    void dirtyRoomPicker.fetchNextPage();
                  }
                }}
                options={[...roomChoices.values()].map((r) => ({
                  value: String(r.id),
                  label: `Phòng #${r.roomNumber} (Tầng ${r.floorNumber} - ${getRoomTypeName(r.roomTypeId)}) [Chờ dọn]`,
                }))}
              />
            </Form.Item>

            <Form.Item
              name="priority"
              label="Mức độ ưu tiên"
              rules={[{ required: true }]}
            >
              <Select options={HOUSEKEEPING_PRIORITY_OPTIONS} />
            </Form.Item>

            <div style={{ paddingBottom: 16 }}>
              <Form.Item name="notes" label="Ghi chú dọn phòng">
                <Input.TextArea
                  rows={3}
                  placeholder="VD: Khách yêu cầu thay toàn bộ drap giường mới, bổ sung thêm khăn tắm, trà cafe..."
                  maxLength={2000}
                  showCount
                />
              </Form.Item>
            </div>
          </Form>
        </Modal>
      );
    },
  );
