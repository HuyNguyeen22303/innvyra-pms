import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { App as AntdApp } from 'antd';
import {
  keepPreviousData,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { employeesApi } from '../../../api/employees.api.ts';
import { hotelSessionGeneration } from '../../../auth/hotelSession.ts';
import type { Role } from '../../../types/employees.types.ts';
import {
  getApiErrorCode,
  getApiErrorMessage,
} from '../../../utils/apiError.ts';
import { registerStaffMembers } from '../../../utils/staffDirectory.ts';

export const ALL_ROLES: Role[] = [
  'ADMIN',
  'MANAGER',
  'RECEPTIONIST',
  'ACCOUNTANT',
  'HOUSEKEEPING',
  'TECHNICIAN',
];

export type EmployeeSortField = 'fullName' | 'createdAt' | 'username';
export type EmployeeSortOrder = 'asc' | 'desc';

function readEmployeeErrorCode(err: unknown): string | undefined {
  const standard = getApiErrorCode(err);
  if (standard) return standard;
  if (!err || typeof err !== 'object') return undefined;
  return (err as { response?: { data?: { code?: string } } }).response?.data
    ?.code;
}

export function useEmployees() {
  const [directoryGeneration] = useState(hotelSessionGeneration);
  const { message: appMessage } = AntdApp.useApp();
  const queryClient = useQueryClient();

  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [roleFilter, setRoleFilter] = useState<Role | undefined>(undefined);
  const [statusFilter, setStatusFilter] = useState<boolean | undefined>(
    undefined,
  );
  const [sortBy, setSortBy] = useState<EmployeeSortField>('fullName');
  const [sortOrder, setSortOrder] = useState<EmployeeSortOrder>('asc');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(20);

  const {
    data: employeesRes,
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useQuery({
    queryKey: [
      'employees',
      {
        page: currentPage,
        limit: pageSize,
        search: debouncedSearch || undefined,
        role: roleFilter,
        isActive: statusFilter,
        sortBy,
        sortOrder,
      },
    ],
    queryFn: () =>
      employeesApi.list({
        page: currentPage,
        limit: pageSize,
        search: debouncedSearch || undefined,
        role: roleFilter,
        isActive: statusFilter,
        sortBy,
        sortOrder,
      }),
    placeholderData: keepPreviousData,
  });

  const employeeItems = useMemo(
    () => employeesRes?.data?.items ?? [],
    [employeesRes],
  );
  const deferredEmployeeItems = useDeferredValue(employeeItems);
  const tableEmployees =
    deferredEmployeeItems.length > 0 ? deferredEmployeeItems : employeeItems;
  const paginationTotal = employeesRes?.data?.pagination?.total ?? 0;

  useEffect(() => {
    if (employeesRes?.data?.items) {
      registerStaffMembers(employeesRes.data.items, directoryGeneration);
    }
  }, [employeesRes, directoryGeneration]);

  const { data: totalAllRes } = useQuery({
    queryKey: ['employees', 'kpi', 'total-all'],
    queryFn: () => employeesApi.list({ limit: 1 }),
    staleTime: 60000,
  });

  const { data: totalActiveRes } = useQuery({
    queryKey: ['employees', 'kpi', 'total-active'],
    queryFn: () => employeesApi.list({ isActive: true, limit: 1 }),
    staleTime: 60000,
  });

  const { data: totalInactiveRes } = useQuery({
    queryKey: ['employees', 'kpi', 'total-inactive'],
    queryFn: () => employeesApi.list({ isActive: false, limit: 1 }),
    staleTime: 60000,
  });

  const roleKpiQueries = useQueries({
    queries: ALL_ROLES.map((role) => ({
      queryKey: ['employees', 'kpi', 'role', role],
      queryFn: () => employeesApi.list({ role, limit: 1 }),
      staleTime: 60000,
    })),
  });

  const roleCounts = useMemo(() => {
    const counts: Record<Role, number> = {
      ADMIN: 0,
      MANAGER: 0,
      RECEPTIONIST: 0,
      ACCOUNTANT: 0,
      HOUSEKEEPING: 0,
      TECHNICIAN: 0,
    };
    ALL_ROLES.forEach((r, idx) => {
      counts[r] = roleKpiQueries[idx]?.data?.data?.pagination?.total ?? 0;
    });
    return counts;
  }, [roleKpiQueries]);

  const deactivateMutation = useMutation({
    mutationFn: (id: string) => employeesApi.deactivate(id),
    onSuccess: (res) => {
      appMessage.success(
        `Đã vô hiệu hóa tài khoản ${res.data.fullName} và thu hồi mọi phiên đăng nhập!`,
      );
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      queryClient.invalidateQueries({ queryKey: ['staff-directory-global'] });
    },
    onError: (err: unknown) => {
      const code = readEmployeeErrorCode(err);
      if (code === 'SUBSCRIPTION_LIMIT_REACHED') {
        appMessage.error(
          'Đã đạt hạn mức tài khoản hoạt động của gói. Liên hệ Innvyra để đổi gói.',
        );
      } else if (code === 'LAST_ADMIN') {
        appMessage.error(
          'Không thể vô hiệu hóa Quản trị viên cuối cùng còn lại trong khách sạn!',
        );
      } else if (code === 'ALREADY_DEACTIVATED') {
        appMessage.warning('Tài khoản nhân viên này đã bị vô hiệu hóa từ trước.');
      } else if (code === 'FORBIDDEN') {
        appMessage.error(
          'Bạn không có quyền vô hiệu hóa nhân viên có cấp bậc bằng hoặc cao hơn.',
        );
      } else {
        appMessage.error(
          getApiErrorMessage(
            err,
            'Thao tác vô hiệu hóa thất bại. Vui lòng thử lại.',
          ),
        );
      }
    },
  });

  const activateMutation = useMutation({
    mutationFn: (id: string) => employeesApi.activate(id),
    onSuccess: (res) => {
      appMessage.success(
        `Đã mở lại tài khoản cho nhân viên ${res.data.fullName} thành công!`,
      );
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      queryClient.invalidateQueries({ queryKey: ['staff-directory-global'] });
    },
    onError: (err: unknown) => {
      const code = readEmployeeErrorCode(err);
      if (code === 'ALREADY_ACTIVE') {
        appMessage.warning('Tài khoản nhân viên này đang hoạt động.');
      } else if (code === 'FORBIDDEN') {
        appMessage.error(
          'Bạn không có quyền mở lại tài khoản cho nhân viên có cấp bậc bằng hoặc cao hơn.',
        );
      } else {
        appMessage.error(
          getApiErrorMessage(
            err,
            'Thao tác mở lại tài khoản thất bại. Vui lòng thử lại.',
          ),
        );
      }
    },
  });

  const handleSearchChange = useCallback((val: string) => {
    setDebouncedSearch(val.trim());
    setCurrentPage(1);
  }, []);

  const handleRoleChange = useCallback((role: Role | undefined) => {
    setRoleFilter(role);
    setCurrentPage(1);
  }, []);

  const handleRoleTagClick = useCallback((role: Role) => {
    setRoleFilter((current) => (current === role ? undefined : role));
    setCurrentPage(1);
  }, []);

  const handleStatusChange = useCallback((status: boolean | undefined) => {
    setStatusFilter(status);
    setCurrentPage(1);
  }, []);

  const handleSortChange = useCallback(
    (field: EmployeeSortField, order: EmployeeSortOrder) => {
      setSortBy(field);
      setSortOrder(order);
      setCurrentPage(1);
    },
    [],
  );

  const handleResetFilters = useCallback(() => {
    setDebouncedSearch('');
    setRoleFilter(undefined);
    setStatusFilter(undefined);
    setSortBy('fullName');
    setSortOrder('asc');
    setCurrentPage(1);
  }, []);

  const handleTablePageChange = useCallback((page: number, size: number) => {
    setCurrentPage(page);
    setPageSize(size);
  }, []);

  const handleRefreshAll = useCallback(() => {
    void refetch();
    queryClient.invalidateQueries({ queryKey: ['employees', 'kpi'] });
  }, [queryClient, refetch]);

  return {
    tableEmployees,
    paginationTotal,
    isLoading,
    isFetching,
    isError,
    refetch,
    handleRefreshAll,
    totalAll: totalAllRes?.data?.pagination?.total,
    totalActive: totalActiveRes?.data?.pagination?.total,
    totalInactive: totalInactiveRes?.data?.pagination?.total,
    roleCounts,
    debouncedSearch,
    roleFilter,
    statusFilter,
    sortBy,
    sortOrder,
    currentPage,
    pageSize,
    handleSearchChange,
    handleRoleChange,
    handleRoleTagClick,
    handleStatusChange,
    handleSortChange,
    handleResetFilters,
    handleTablePageChange,
    deactivateEmployee: deactivateMutation.mutate,
    isDeactivatePending: deactivateMutation.isPending,
    activateEmployee: activateMutation.mutate,
    isActivatePending: activateMutation.isPending,
  };
}
