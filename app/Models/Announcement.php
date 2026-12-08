<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Announcement extends Model
{
    public const CATEGORIES = [
        'Holy Mass Announcements',
        'Mass Schedule Changes',
        'Parish Activities',
        'Feast Day Celebrations',
        'Baptism Announcements',
        'Wedding Announcements',
        'Funeral Service Information',
        'Recollections & Seminars',
        'Youth Activities',
        'Ministry Meetings',
        'Community Outreach Programs',
        'Emergency Announcements',
        'Other Important Parish Information',
    ];

    protected $fillable = [
        'title',
        'category',
        'content',
        'excerpt',
        'image_path',
        'attachment_path',
        'attachment_name',
        'status',
        'is_urgent',
        'is_public',
        'audience_type',
        'target_audience',
        'published_at',
        'expires_at',
        'author_id',
        'author_name',
    ];

    protected $casts = [
        'is_urgent' => 'boolean',
        'is_public' => 'boolean',
        'published_at' => 'datetime',
        'expires_at' => 'datetime',
    ];

    public function author()
    {
        return $this->belongsTo(User::class, 'author_id');
    }

    public function reads()
    {
        return $this->hasMany(AnnouncementRead::class);
    }

    public function scopeCurrentlyPublished($query)
    {
        $now = now();

        return $query->where(function ($q) use ($now) {
            $q->where('status', 'published')
                ->orWhere(function ($sq) use ($now) {
                    $sq->where('status', 'scheduled')
                        ->whereNotNull('published_at')
                        ->where('published_at', '<=', $now);
                });
        })->where(function ($q) use ($now) {
            $q->whereNull('expires_at')
                ->orWhere('expires_at', '>', $now);
        });
    }
}
