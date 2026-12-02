import React from 'react';
import ParishLogin from './parish-login';
import { ParishState } from '@/lib/parish-store';
import { AdminUser } from '@/types/parish';

interface LoginProps {
    initialData?: ParishState;
    admins?: AdminUser[];
    securityNotice?: string;
    canResetPassword?: boolean;
    status?: string;
}

export default function Login(props: LoginProps) {
    return <ParishLogin {...props} />;
}
