import { useDeferredValue, useMemo, useState } from 'react';
import { App as AntdApp } from 'antd';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import dayjs from 'dayjs';
import { guestsApi } from '../../../api/guests.api.ts';
import type {
  CreateGuestDto,
  GuestDetail,
  GuestSummary,
} from '../../../types/guests.types.ts';
import { getApiErrorMessage } from '../../../utils/apiError.ts';

const GUEST_PAGE_LIMIT = 100;
const MAX_GUEST_PAGES = 100;

const normalizeSearchText = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();

const digitsOnly = (value: string): string => value.replace(/\D/g, '');

const isDomesticGuest = (guest: GuestSummary): boolean => {
  const nationality = (guest.nationality || '').trim().toLowerCase();
  return !nationality || nationality === 'việt nam' || nationality === 'vietnam';
};

async function fetchAllGuests(): Promise<GuestSummary[]> {
  const firstRes = await guestsApi.getAll({ page: 1, limit: GUEST_PAGE_LIMIT });
  const firstPage = firstRes.data;
  if (!firstPage) return [];

  const totalPages = Math.max(
    1,
    Math.min(firstPage.pagination?.totalPages || 1, MAX_GUEST_PAGES),
  );
  if (totalPages === 1) return firstPage.items || [];

  const remainingPages = await Promise.all(
    Array.from({ length: totalPages - 1 }, (_, index) =>
      guestsApi.getAll({ page: index + 2, limit: GUEST_PAGE_LIMIT }),
    ),
  );

  return [
    ...(firstPage.items || []),
    ...remainingPages.flatMap((res) => res.data?.items || []),
  ];
}

interface UseGuestsOptions {
  selectedGuestId: string | null;
  onCreateSuccess: () => void;
  onUpdateSuccess: () => void;
  onDeleteSuccess: () => void;
}

export function useGuests({
  selectedGuestId,
  onCreateSuccess,
  onUpdateSuccess,
  onDeleteSuccess,
}: UseGuestsOptions) {
  const { message: appMessage } = AntdApp.useApp();
  const queryClient = useQueryClient();

  const [searchKeyword, setSearchKeyword] = useState<string>('');
  const [selectedNationality, setSelectedNationality] = useState<
    string | undefined
  >(undefined);
  const [sortBy, setSortBy] = useState<'fullName' | 'createdAt'>('fullName');

  const {
    data: allGuestsData,
    isLoading,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ['guests', 'directory'],
    queryFn: fetchAllGuests,
    placeholderData: keepPreviousData,
  });

  const allGuests = useMemo<GuestSummary[]>(
    () => allGuestsData || [],
    [allGuestsData],
  );

  const stats = useMemo(() => {
    let domestic = 0;
    for (const guest of allGuests) {
      if (isDomesticGuest(guest)) domestic += 1;
    }
    return {
      total: allGuests.length,
      domestic,
      international: allGuests.length - domestic,
    };
  }, [allGuests]);

  const guests: GuestSummary[] = useMemo(() => {
    const keyword = normalizeSearchText(searchKeyword);
    const keywordDigits = digitsOnly(searchKeyword);

    let result = allGuests;

    if (keyword) {
      result = result.filter((guest) => {
        const name = normalizeSearchText(guest.fullName || '');
        if (name.includes(keyword)) return true;

        const email = normalizeSearchText(guest.email || '');
        if (email.includes(keyword)) return true;

        return keywordDigits.length >= 2
          ? digitsOnly(guest.phone || '').includes(keywordDigits)
          : false;
      });
    }

    if (selectedNationality === 'VIETNAM') {
      result = result.filter(isDomesticGuest);
    } else if (selectedNationality === 'FOREIGN') {
      result = result.filter((guest) => !isDomesticGuest(guest));
    }

    return [...result].sort((a, b) => {
      if (sortBy === 'createdAt') {
        const aTime = a.createdAt ? dayjs(a.createdAt).valueOf() : 0;
        const bTime = b.createdAt ? dayjs(b.createdAt).valueOf() : 0;
        return bTime - aTime;
      }
      return (a.fullName || '').localeCompare(b.fullName || '', 'vi', {
        sensitivity: 'base',
      });
    });
  }, [allGuests, searchKeyword, selectedNationality, sortBy]);

  const deferredGuests = useDeferredValue(guests);
  const tableGuests = deferredGuests.length > 0 ? deferredGuests : guests;

  const { data: detailRes, isLoading: isDetailLoading } = useQuery({
    queryKey: ['guest-detail', selectedGuestId],
    queryFn: () => guestsApi.getById(selectedGuestId!),
    enabled: !!selectedGuestId,
  });

  const guestDetail: GuestDetail | undefined = detailRes?.data;

  const createMutation = useMutation({
    mutationFn: (data: CreateGuestDto) => guestsApi.create(data),
    onSuccess: (response) => {
      appMessage.success('Thêm hồ sơ khách hàng thành công!');
      if (response.warnings?.length) {
        appMessage.warning(
          'Hồ sơ có dấu hiệu trùng với khách đã có. Vui lòng kiểm tra lại.',
        );
      }
      onCreateSuccess();
      queryClient.invalidateQueries({ queryKey: ['guests'] });
    },
    onError: (err: unknown) => {
      appMessage.error(getApiErrorMessage(err, 'Không thể thêm khách hàng.'));
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<CreateGuestDto> }) =>
      guestsApi.update(id, data),
    onSuccess: (response) => {
      appMessage.success('Cập nhật hồ sơ thành công!');
      if (response.warnings?.length) {
        appMessage.warning(
          'Hồ sơ có dấu hiệu trùng với khách đã có. Vui lòng kiểm tra lại.',
        );
      }
      onUpdateSuccess();
      queryClient.invalidateQueries({ queryKey: ['guests'] });
      if (selectedGuestId) {
        queryClient.invalidateQueries({
          queryKey: ['guest-detail', selectedGuestId],
        });
      }
    },
    onError: (err: unknown) => {
      appMessage.error(getApiErrorMessage(err, 'Cập nhật thất bại.'));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => guestsApi.delete(id),
    onSuccess: () => {
      appMessage.success('Đã lưu trữ / xóa hồ sơ khách hàng!');
      onDeleteSuccess();
      queryClient.invalidateQueries({ queryKey: ['guests'] });
    },
    onError: (err: unknown) => {
      appMessage.error(getApiErrorMessage(err, 'Không thể xóa hồ sơ.'));
    },
  });

  return {
    tableGuests,
    stats,
    isLoading,
    isFetching,
    refetch,
    guestDetail,
    isDetailLoading,
    searchKeyword,
    setSearchKeyword,
    selectedNationality,
    setSelectedNationality,
    sortBy,
    setSortBy,
    createGuest: createMutation.mutate,
    updateGuest: updateMutation.mutate,
    deleteGuest: deleteMutation.mutate,
    isSubmitting: createMutation.isPending || updateMutation.isPending,
  };
}
