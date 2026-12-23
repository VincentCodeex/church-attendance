import React from 'react';
import ParishLogin from './parish-login';
import { ParishState } from '@/lib/parish-store';
import { AdminUser, PublicBulletinItem } from '@/types/parish';

interface LoginProps {
    initialData?: ParishState;
    admins?: AdminUser[];
    securityNotice?: string;
    publicBulletins?: PublicBulletinItem[];
    canResetPassword?: boolean;
    status?: string;
}

export default function Login(props: LoginProps) {
    return <ParishLogin {...props} />;
}
